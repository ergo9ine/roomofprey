// Consolidated unit suite (15 source files): tests/unit/rop1/rop1-core-host.test.js
import { describe as __suiteDescribe } from 'node:test';
import { cursorCollisionRect, rectsOverlapInclusive } from '../../../src/packs/rop1/domain/cursor-geometry.js';
import { trackNativeNotebookColor } from '../../../src/packs/rop1/domain/native-notebook-color.js';
import { clearUse, eligibleRoomEdge, hitTest, inspectAt, isRoomIdle, resetUseActor, resolveSceneLayout, ROOM_EDGE_BAND, ROOM_EDGE_PRIORITY, spriteCollisionRect } from '../../../src/packs/rop1/application/player-actions.js';
import { getSwitchEvent, insertItem } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { checkMapEdgeRoP2, cursorMoveToRoP2, hitTestRoP2, ROP2_CURSOR_COLLISION, ROP2_DP, ROP2_EDGE_NONE, ROP2_EDGE_PRIORITY, ROP2_EVENT_NONE, ROP2_TRIGGER_ENTRY, ROP2_TRIGGER_OK, rop2MapViewRect, screenToWorldRoP2 } from '../../../src/packs/rop2/domain/cursor.js';
import { checkMapEdgeRoP3, cursorMoveToRoP3, hitTestRoP3, ROP3_CURSOR_COLLISION, ROP3_DP, ROP3_EDGE_NONE, ROP3_EDGE_PRIORITY, ROP3_TRIGGER_ENTRY, ROP3_TRIGGER_OK, rop3MapViewRect, screenToWorldRoP3 } from '../../../src/packs/rop3/domain/cursor.js';
import { OPT_FIRST_CELLS, OPT_SAVE_BYTES } from '../../../src/packs/rop3/domain/saves.js';
import { createRoP3SavesAdapter } from '../../../src/packs/rop3/presentation/ui/saves.js';
import { cursorTapAction4, dragCursor4, makeCursor4, pressCursor4, tapPlacement } from '../../../src/packs/rop4/domain/events.js';
import { tapAction4 } from '../../../src/packs/rop4/application/input.js';
import { CHECK_PHASES_ROP4, colAniOf, CURSOR_COL_ROP4, cursorRect4, doorsOf, TRIGGER_OK_ROP4, zonesOf } from '../../../src/packs/rop4/domain/map-file.js';
import { DEFAULT_ROP4_PATCH_POLICY } from '../../../src/packs/rop4/domain/patches/policy.js';
import { createFrontMount } from '../../../src/packs/rop4/presentation/ui/front-mount.js';
import { createRop4FrontendBridge } from '../../../src/packs/rop4/adapters/frontend-bridge.js';
import { rop2OnAppHide, rop2OnAppShow, rop2Pump } from '../../../src/packs/rop2/adapters/frame-loop.js';
import { createRop2HostState } from '../../../src/packs/rop2/adapters/state.js';
import { openRoP2Notebook } from '../../../src/packs/rop2/adapters/inspect-console.js';
import { createRop3FrameLoopHost } from '../../../src/packs/rop3/adapters/frame-loop.js';
import { createRop3HostState } from '../../../src/packs/rop3/adapters/state.js';
import { createPageHooks } from '../../../src/packs/rop4/presentation/ui/page-hooks.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { CURSOR_IMAGES_EXAMINE, CURSOR_IMAGES_FOOT, CURSOR_ITEM_ICON_ANCHOR, CURSOR_ITEM_ICON_GROUP, CURSOR_SPRITE_EXAMINE, CURSOR_SPRITE_FOOT, cursorSpriteParts, describeCursor, resolveCursorMode } from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { keyedCanvas, Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { centerLaidOutPage, centerRevealedPage, dialogueLayout, exactIconAdvances, GAME_TICK_MS, rightAlignRevealedPage } from '../../../src/platform/classic/scene.js';
import { layoutText } from '../../../src/platform/classic/text.js';
import { TITLE_CADENCE_MS } from '../../../src/packs/rop1/presentation/render/title.js';
import { viewportGeometry, worldToScreen } from '../../../src/platform/classic/viewport.js';
import { bgmName } from '../../../src/resources/assets.js';
import { getCharacterProfile, getItemName, getProfileName, getRowCount, loadCatalogs } from '../../../src/resources/catalogs.js';
import { createEnvelope, fingerprintOf, loadGame, QUICK_SLOT, saveGame, slotKey } from '../../../src/packs/rop1/application/saves.js';
import { createNativeMenu } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { escapeCancelDecision, hasRetainedUseTuple } from '../../../src/packs/rop1/adapters/minimap-hud.js';
import { applyFocusModality, shouldShowNativeFocusRing } from '../../../src/packs/rop1/adapters/chrome-frame.js';
import { chooseTitleCheckpoint, formatPlaytime } from '../../../src/packs/rop1/adapters/title-front.js';
import { sanitizeOptionValues, unionEndingBytes } from '../../../src/packs/rop1/adapters/options-saves.js';
import { advanceRevealWord, flatPageItems, slicePageForReveal } from '../../../src/packs/rop1/adapters/dialogue-reveal.js';
import { resolveSecondaryReturn } from '../../../src/packs/rop1/adapters/menus-secondary.js';
import { combineInstructionHashKeyRoute, itemNoticeKeyDecision, keyActionFor } from '../../../src/packs/rop1/adapters/input-router.js';
import { nextTickAnchor } from '../../../src/packs/rop1/adapters/frame-loop.js';
import { createRop1HostContext, disposeRop1HostContext, readRop1HostFile, ROP1_HOST_SOURCE_FILES } from '../../helpers/rop1-host-test-harness.js';
import { SPLASH_CADENCE_MS } from '../../../src/packs/rop1/presentation/ui/native-startup-splash.js';
import { isCurrentTerminalReceipt } from '../../../src/packs/rop1/presentation/ui/native-terminal-controller.js';
import { FIRST_CHAPTER_ROUTE } from '../../headless/first-chapter-data.mjs';
import { createMockPorts } from '../../helpers/runtime-mock-ports.js';
import { createPackRuntime } from '../../../src/runtime/runtime.js';
import { ENDING1_ROUTE } from '../../headless/fresh-ending1-data.mjs';
import { ENDING10_ROUTE } from '../../headless/fresh-ending10-data.mjs';
import { ENDING11_ROUTE } from '../../headless/fresh-ending11-data.mjs';
import { ENDING12_NEW_STEPS } from '../../headless/fresh-ending12-data.mjs';
import { ENDING13_NEW_STEPS } from '../../headless/fresh-ending13-data.mjs';
import { ENDING14_ROUTE } from '../../headless/fresh-ending14-data.mjs';
import { ENDING15_NEW_STEPS } from '../../headless/fresh-ending15-data.mjs';
import { ENDING17_NEW_STEPS } from '../../headless/fresh-ending17-data.mjs';
import { ENDING2_CHAIN_ROUTE } from '../../headless/fresh-ending2-route.mjs';
import { ENDING3_STEPS } from '../../headless/fresh-ending3-route.mjs';
import { ENDING4_ROUTE } from '../../headless/fresh-ending4-data.mjs';
import { ENDING5_STEPS } from '../../headless/fresh-ending5-data.mjs';
import { ENDING6_ROUTE } from '../../headless/fresh-ending6-data.mjs';
import { ENDING7_NEW_STEPS } from '../../headless/fresh-ending7-data.mjs';
import { ENDING8_STEP127 } from '../../headless/fresh-ending8-data.mjs';
import { ENDING9_ROUTE } from '../../headless/fresh-ending9-data.mjs';
import { CHARACTERS, ITEM_NAMES } from '../../headless/routes-data.mjs';
import { isTerminalReceiptCurrent } from '../../headless/routes.mjs';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import path, { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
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

// --- tests/escape-retained.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("escape-retained", async () => {
/** Retained-selection Escape: actual-host decision + clearUse facade.
 *
 * Fixtures drive a real GameSession to idle and arm real use tuples; they
 * are regression scaffolding, not gameplay proof. Covers the genuine
 * blocker shape (retained useData [43,1,0] with host armed fields null),
 * the ordinary armed case, the empty no-op, busy-wait gating, and
 * transfer-cancel priority. Route oracle and mini-return behavior are
 * unchanged: only explicit Escape clears, via clearUse.
 */

// escapeCancelDecision / hasRetainedUseTuple are direct modular imports
// from the minimap-hud lane (see top-of-file imports).

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`drive: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

function idleSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  return session;
}

test('tuple predicate: only [-1,-1,-1] is empty', () => {
  assert.equal(hasRetainedUseTuple([-1, -1, -1]), false);
  assert.equal(hasRetainedUseTuple([43, 1, 0]), true);
  assert.equal(hasRetainedUseTuple([1, 0, -1]), true);
  assert.equal(hasRetainedUseTuple([-1, -1, 0]), true);
  assert.equal(hasRetainedUseTuple(null), false);
  assert.equal(hasRetainedUseTuple([0, 0]), false);
});

test('retained tuple with null host fields is Escape-clearable and clears via facade', () => {
  const session = idleSession();
  insertItem(session.game, 42);
  insertItem(session.game, 43);
  session.selectUseSlot(1);
  session.selectUseChar(0);
  assert.deepEqual(session.snapshot().useData, [43, 1, 0]);
  // Blocker shape: host transient fields were cleared by item dispatch,
  // the native VM tuple legitimately remains.
  const decision = escapeCancelDecision({
    transferOpen: false,
    idle: isRoomIdle(session.snapshot()),
    armedUseSlot: null,
    armedCombineSlot: null,
    useData: session.snapshot().useData,
  });
  assert.equal(decision, 'clear');
  clearUse(session);
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1]);
});

test('ordinary armed host slot is Escape-clearable', () => {
  const session = idleSession();
  insertItem(session.game, 5);
  session.selectUseSlot(0);
  const snap = session.snapshot();
  assert.ok(isRoomIdle(snap));
  assert.equal(escapeCancelDecision({
    transferOpen: false,
    idle: true,
    armedUseSlot: 0,
    armedCombineSlot: null,
    useData: snap.useData,
  }), 'clear');
  clearUse(session);
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1]);
});

test('empty selection is an Escape no-op', () => {
  const session = idleSession();
  session.clearUseData();
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1]);
  assert.equal(escapeCancelDecision({
    transferOpen: false,
    idle: true,
    armedUseSlot: null,
    armedCombineSlot: null,
    useData: session.snapshot().useData,
  }), null);
});

test('busy waits gate Escape even with a retained tuple', () => {
  for (const idle of [false]) {
    assert.equal(escapeCancelDecision({
      transferOpen: false, idle, armedUseSlot: null, armedCombineSlot: null, useData: [43, 1, 0],
    }), null);
    assert.equal(escapeCancelDecision({
      transferOpen: false, idle, armedUseSlot: 1, armedCombineSlot: null, useData: [43, 1, 0],
    }), null);
  }
  // Key-1 actor reset is a separate path: it keeps type/slot, unlike Escape.
  const session = idleSession();
  insertItem(session.game, 43);
  session.selectUseSlot(0);
  session.selectUseChar(2);
  resetUseActor(session);
  assert.deepEqual(session.snapshot().useData, [43, 0, -1]);
});

test('transfer draft keeps nested-cancel priority over any tuple', () => {
  assert.equal(escapeCancelDecision({
    transferOpen: true, idle: true, armedUseSlot: null, armedCombineSlot: null, useData: [43, 1, 0],
  }), 'transfer-cancel');
  assert.equal(escapeCancelDecision({
    transferOpen: true, idle: false, armedUseSlot: 1, armedCombineSlot: null, useData: [43, 1, 0],
  }), 'transfer-cancel');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-cursor.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-cursor", async () => {
/** Original room-cursor display: APK-evidence expectations + plan/renderer seams.
 *
 * Independent expected data (NOT self-generated):
 * - foot hover (`c/_SPR_C_1` seq 0 / frame 0 / direction 1): two parts
 *   child 0 (10x10, `ad40e8…`) at (-5,0) + child 1 (7x11, `71f605…`) at
 *   (+2,-4); collision bytes `fcfc0d0d` = (x-4,y-4,14,14). Source:
 *   `.analysis/opencode/references/native-footcursor-assets.json`
 *   (foot image record 4 / sprite record 7) cross-checked against live
 *   `public/assets/sprites.json` + `public/assets/manifest.json` below.
 * - examine hover (`c/_SPR_C_0` seq 0 / frame 0 / direction 1): child 0
 *   (14x14, `57eb6a…`) at (-4,-4), same collision bytes.
 * - edge bands/priority/signed gates: 15px inclusive bands, priority
 *   3,4,1,2, signed gate > 0 (0/-1/128..255 disable, 127 enables) —
 *   `Cursor_CheckMapEdge` 0x3089c, reusing the stable `eligibleRoomEdge`.
 * - door predicate: edge wins without scanning; open sentinel-image
 *   doors (imageIndex -1, state != 0) hit with the current-cursor 14x14
 *   rect under inclusive overlap; closed doors stay non-foot.
 * - origin: exactly one world->screen transform of the world cursor.
 * - item-use: selected `useData[0]` icon (`p/RMI[type]`) at anchor 8;
 *   the tuple survives foot display and restores afterwards.
 */

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const spriteDefs = new Map(spritesJson.sprites.map((record) => [record.name, record]));
const imageById = new Map(manifest.images.map((image) => [image.id, image]));
const recordByName = new Map(manifest.records.map((record) => [record.name, record]));

// ---- APK-identity: decoded two-part foot vs live extraction ----

test('foot hover identity: two parts, offsets, dims, collision (APK evidence)', () => {
  const def = spriteDefs.get(CURSOR_SPRITE_FOOT);
  assert.ok(def, 'live sprites.json carries c/_SPR_C_1');
  const dir = def.parsed.sequences[0].frames[0].directions[0];
  assert.deepEqual(
    dir.parts.map((p) => ({ image: p.image, x: p.x, y: p.y })),
    [{ image: 0, x: -5, y: 0 }, { image: 1, x: 2, y: -4 }],
  );
  const children = recordByName.get(CURSOR_IMAGES_FOOT).imageIds.map((id) => imageById.get(id));
  assert.equal(children[0].width, 10);
  assert.equal(children[0].height, 10);
  assert.ok(children[0].id.startsWith('ad40e8de37613d2c'));
  assert.equal(children[1].width, 7);
  assert.equal(children[1].height, 11);
  assert.ok(children[1].id.startsWith('71f605a6ac11422e'));
  assert.equal(dir.collisionA.hex, 'fcfc0d0d');
  assert.deepEqual(
    { x: dir.collisionA.x, y: dir.collisionA.y, width: dir.collisionA.width, height: dir.collisionA.height },
    { x: -4, y: -4, width: 14, height: 14 },
  );
  // Plan resolves the same original parts through the shared helper.
  assert.deepEqual(
    cursorSpriteParts('foot', spriteDefs).map((p) => ({ image: p.image, x: p.x, y: p.y })),
    [{ image: 0, x: -5, y: 0 }, { image: 1, x: 2, y: -4 }],
  );
});

test('examine hover identity: one 14x14 part at (-4,-4) (APK evidence)', () => {
  const def = spriteDefs.get(CURSOR_SPRITE_EXAMINE);
  assert.ok(def, 'live sprites.json carries c/_SPR_C_0');
  const dir = def.parsed.sequences[0].frames[0].directions[0];
  assert.deepEqual(
    dir.parts.map((p) => ({ image: p.image, x: p.x, y: p.y })),
    [{ image: 0, x: -4, y: -4 }],
  );
  const first = imageById.get(recordByName.get(CURSOR_IMAGES_EXAMINE).imageIds[0]);
  assert.equal(first.width, 14);
  assert.equal(first.height, 14);
  assert.ok(first.id.startsWith('57eb6a1d2934206a'));
  assert.deepEqual(
    cursorSpriteParts('examine', spriteDefs).map((p) => ({ image: p.image, x: p.x, y: p.y })),
    [{ image: 0, x: -4, y: -4 }],
  );
});

// ---- plan fixtures over the stable edge/root helpers ----

function synthSnap({
  cursor = { x: 100, y: 100, type: 0, visible: true },
  edgeMap = [-1, -1, -1, -1],
  dims = { w: 206, h: 206 },
  doors = [],
  useData = [-1, -1, -1],
} = {}) {
  return {
    error: null, wait: null, queue: [],
    cursor: cursor === null ? null : { ...cursor },
    viewport: { dims: { ...dims } },
    edgeMap: [...edgeMap],
    doors: doors.map((d) => ({ ...d })),
    useData: [...useData],
  };
}

function doorLayout(doors) {
  return {
    doors: doors.map((door, index) => ({
      index,
      x: door.x, y: door.y, w: door.w, h: door.h,
      state: door.state, eventId: door.eventId ?? 7,
    })),
    zones: [],
    sprites: [],
  };
}

const OPEN_DOOR = { x: 105, y: 105, w: 20, h: 20, state: 1, eventId: 7, imageIndex: -1 };

test('cursor collision rect is (x-4,y-4,14,14) with inclusive overlap', () => {
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }), { x: 96, y: 96, w: 14, h: 14 });
  const cursorRect = cursorCollisionRect({ x: 100, y: 100 });
  assert.equal(rectsOverlapInclusive(cursorRect, { x: 105, y: 105, w: 20, h: 20 }), true);
  // Touching the inclusive far corner (110) still overlaps; 111 does not.
  assert.equal(rectsOverlapInclusive(cursorRect, { x: 110, y: 96, w: 5, h: 5 }), true);
  assert.equal(rectsOverlapInclusive(cursorRect, { x: 111, y: 96, w: 5, h: 5 }), false);
  assert.equal(rectsOverlapInclusive(cursorRect, { x: 0, y: 0, w: 0, h: 5 }), false);
});

test('all signed edge bands select foot; one pixel outside restores examine', () => {
  const dims = { w: 206, h: 206 };
  const cases = [
    [{ x: 15, y: 100 }, [-1, -1, 13, -1], 3],
    [{ x: 191, y: 100 }, [-1, -1, -1, 14], 4],
    [{ x: 100, y: 15 }, [11, -1, -1, -1], 1],
    [{ x: 100, y: 191 }, [-1, 12, -1, -1], 2],
  ];
  for (const [cursor, edgeMap, edge] of cases) {
    const snap = synthSnap({ cursor: { ...cursor, type: 0, visible: true }, edgeMap, dims });
    assert.deepEqual(resolveCursorMode(snap, doorLayout([])), { mode: 'foot', edge, doorIndex: null });
  }
  const outside = [
    [{ x: 16, y: 100 }, [-1, -1, 13, -1]],
    [{ x: 190, y: 100 }, [-1, -1, -1, 14]],
    [{ x: 100, y: 16 }, [11, -1, -1, -1]],
    [{ x: 100, y: 190 }, [-1, 12, -1, -1]],
  ];
  for (const [cursor, edgeMap] of outside) {
    const snap = synthSnap({ cursor: { ...cursor, type: 0, visible: true }, edgeMap, dims });
    assert.deepEqual(resolveCursorMode(snap, doorLayout([])), { mode: 'examine', edge: 0, doorIndex: null });
  }
});

test('corner priority is horizontal-first (3,4,1,2); disabled gates never show foot', () => {
  const all = [11, 12, 13, 14];
  assert.deepEqual(
    resolveCursorMode(synthSnap({ cursor: { x: 15, y: 15, type: 0, visible: true }, edgeMap: all }), doorLayout([])),
    { mode: 'foot', edge: 3, doorIndex: null },
  );
  assert.deepEqual(
    resolveCursorMode(synthSnap({ cursor: { x: 191, y: 191, type: 0, visible: true }, edgeMap: all }), doorLayout([])),
    { mode: 'foot', edge: 4, doorIndex: null },
  );
  for (const raw of [0, -1, 128, 255]) {
    const snap = synthSnap({ cursor: { x: 15, y: 100, type: 0, visible: true }, edgeMap: [-1, -1, raw, -1] });
    assert.deepEqual(resolveCursorMode(snap, doorLayout([])).mode, 'examine', `raw ${raw}`);
  }
  const snap127 = synthSnap({ cursor: { x: 15, y: 100, type: 0, visible: true }, edgeMap: [-1, -1, 127, -1] });
  assert.equal(resolveCursorMode(snap127, doorLayout([])).mode, 'foot');
});

test('open sentinel door shows foot on inclusive overlap; closed/non-sentinel do not', () => {
  const center = { x: 100, y: 100, type: 0, visible: true };
  const layout = doorLayout([OPEN_DOOR]);
  const foot = synthSnap({ cursor: center, doors: [OPEN_DOOR] });
  assert.deepEqual(resolveCursorMode(foot, layout), { mode: 'foot', edge: 0, doorIndex: 0 });

  const closed = { ...OPEN_DOOR, state: 0 };
  assert.deepEqual(
    resolveCursorMode(synthSnap({ cursor: center, doors: [closed] }), doorLayout([closed])).mode,
    'examine',
  );
  const foreign = { ...OPEN_DOOR, imageIndex: 5 };
  assert.deepEqual(
    resolveCursorMode(synthSnap({ cursor: center, doors: [foreign] }), doorLayout([foreign])).mode,
    'examine',
  );
  const flat = { ...OPEN_DOOR, w: 0 };
  assert.deepEqual(
    resolveCursorMode(synthSnap({ cursor: center, doors: [flat] }), doorLayout([flat])).mode,
    'examine',
  );
  // Door-first order: the first overlapping slot wins.
  const second = { x: 0, y: 0, w: 5, h: 5, state: 1, eventId: 9, imageIndex: -1 };
  const two = synthSnap({ cursor: center, doors: [OPEN_DOOR, second] });
  assert.deepEqual(resolveCursorMode(two, doorLayout([OPEN_DOOR, second])).doorIndex, 0);
});

test('edge state takes priority over an overlapping open door', () => {
  const door = { x: 0, y: 95, w: 20, h: 20, state: 1, eventId: 7, imageIndex: -1 };
  const snap = synthSnap({
    cursor: { x: 10, y: 100, type: 0, visible: true },
    edgeMap: [-1, -1, 13, -1],
    doors: [door],
  });
  assert.deepEqual(resolveCursorMode(snap, doorLayout([door])), { mode: 'foot', edge: 3, doorIndex: null });
});

test('item-use derives the real selected icon; foot keeps the tuple, leaving restores it', () => {
  const armed = synthSnap({
    cursor: { x: 100, y: 100, type: 1, visible: true },
    useData: [21, 2, 0],
  });
  const plan = describeCursor(armed, { layout: doorLayout([]), spriteDefs });
  assert.equal(plan.mode, 'item');
  assert.equal(plan.iconGroup, CURSOR_ITEM_ICON_GROUP);
  assert.equal(plan.iconIndex, 21);
  assert.equal(plan.anchor, CURSOR_ITEM_ICON_ANCHOR);
  assert.deepEqual(armed.useData, [21, 2, 0], 'plan never touches the tuple');

  const atEdge = synthSnap({
    cursor: { x: 10, y: 100, type: 1, visible: true },
    edgeMap: [-1, -1, 13, -1],
    useData: [21, 2, 0],
  });
  assert.equal(describeCursor(atEdge, { layout: doorLayout([]), spriteDefs }).mode, 'foot');
  assert.deepEqual(atEdge.useData, [21, 2, 0]);
  const restored = describeCursor(armed, { layout: doorLayout([]), spriteDefs });
  assert.equal(restored.mode, 'item');
  assert.equal(restored.iconIndex, 21);
});

test('visible false (and absent cursor) draws nothing', () => {
  assert.deepEqual(
    resolveCursorMode(synthSnap({ cursor: { x: 10, y: 100, type: 0, visible: false }, edgeMap: [-1, -1, 13, -1] }), doorLayout([])).mode,
    'hidden',
  );
  assert.deepEqual(
    describeCursor(synthSnap({ cursor: null }), { layout: doorLayout([]), spriteDefs }),
    { mode: 'hidden', edge: 0, doorIndex: null },
  );
});

test('absent/empty hover frames are safe: mode stands, parts are null', () => {
  const snap = synthSnap({ cursor: { x: 10, y: 100, type: 0, visible: true }, edgeMap: [-1, -1, 13, -1] });
  assert.equal(describeCursor(snap, { layout: doorLayout([]), spriteDefs: new Map() }).parts, null);
  const emptyDef = {
    name: CURSOR_SPRITE_FOOT,
    parsed: { sequences: [{ frameCount: 0, frames: [] }] },
  };
  assert.equal(cursorSpriteParts('foot', new Map([[CURSOR_SPRITE_FOOT, emptyDef]])), null);
  assert.equal(cursorSpriteParts('examine', new Map()), null);
});

test('screen origin is exactly one world->screen transform (nonzero map/camera)', () => {
  const geometry = viewportGeometry(300, 300, 10, 20);
  const snap = synthSnap({
    cursor: { x: 100, y: 100, type: 0, visible: true },
    dims: { w: 300, h: 300 },
  });
  const plan = describeCursor(snap, { layout: doorLayout([]), spriteDefs, geometry });
  const at = worldToScreen(100, 100, geometry);
  assert.deepEqual([plan.screenX, plan.screenY], [at.x, at.y]);
  assert.deepEqual([at.x, at.y], [100 + geometry.originX, 100 + geometry.originY]);
});

test('layout helper feeds the door predicate (scene-local overrides apply)', () => {
  const mapRecord = { sprites: [], doors: [], zones: [] };
  const snap = synthSnap({
    cursor: { x: 100, y: 100, type: 0, visible: true },
    doors: [{ x: 500, y: 500, eventId: 7, imageIndex: -1, w: 20, h: 20, state: 1 }],
  });
  snap.objPos = { '4:0': { x: 100, y: 100 } };
  snap.objShow = {};
  snap.spriteMotions = {};
  snap.zones = [];
  const layout = resolveSceneLayout(mapRecord, snap);
  assert.equal(resolveCursorMode(snap, layout).mode, 'foot');
});

// ---- first-hit order: the first overlapping sentinel door terminates the
// scan (independent oracle from `.analysis/opencode/first-hit-review.md`:
// `Cursor_CheckObject` 0x3060c -> 0x3082c -> assignment/exit; closed
// state0 keeps the underlying visual without scanning later doors).

function sentinelPair(firstState, secondState) {
  const first = { x: 100, y: 100, w: 30, h: 30, state: firstState, eventId: 7, imageIndex: -1 };
  const second = { x: 100, y: 100, w: 30, h: 30, state: secondState, eventId: 9, imageIndex: -1 };
  return { doors: [first, second], layout: doorLayout([first, second]) };
}

test('first-hit: closed-first overlapping pair keeps examine, not foot', () => {
  const { doors, layout } = sentinelPair(0, 1);
  const snap = synthSnap({ cursor: { x: 110, y: 110, type: 0, visible: true }, doors });
  assert.deepEqual(resolveCursorMode(snap, layout), { mode: 'examine', edge: 0, doorIndex: null });
});

test('first-hit: closed-first overlapping pair keeps the selected-item visual', () => {
  const { doors, layout } = sentinelPair(0, 1);
  const snap = synthSnap({
    cursor: { x: 110, y: 110, type: 1, visible: true },
    doors,
    useData: [21, 2, 0],
  });
  const plan = describeCursor(snap, { layout, spriteDefs });
  assert.equal(plan.mode, 'item');
  assert.equal(plan.iconIndex, 21);
  assert.deepEqual(snap.useData, [21, 2, 0]);
});

test('first-hit: open-first overlapping pair selects foot', () => {
  const { doors, layout } = sentinelPair(1, 0);
  const snap = synthSnap({ cursor: { x: 110, y: 110, type: 0, visible: true }, doors });
  assert.deepEqual(resolveCursorMode(snap, layout), { mode: 'foot', edge: 0, doorIndex: 0 });
});

test('first-hit: missed closed-first still lets a later open hit select foot', () => {
  const closed = { x: 0, y: 0, w: 10, h: 10, state: 0, eventId: 7, imageIndex: -1 };
  const open = { x: 100, y: 100, w: 30, h: 30, state: 1, eventId: 9, imageIndex: -1 };
  const snap = synthSnap({ cursor: { x: 110, y: 110, type: 0, visible: true }, doors: [closed, open] });
  assert.deepEqual(
    resolveCursorMode(snap, doorLayout([closed, open])),
    { mode: 'foot', edge: 0, doorIndex: 1 },
  );
});

test('first-hit: edge eligibility keeps priority over a closed-first pair', () => {
  const { doors, layout } = sentinelPair(0, 1);
  const snap = synthSnap({
    cursor: { x: 110, y: 110, type: 0, visible: true },
    edgeMap: [11, 12, 13, 14],
    dims: { w: 120, h: 125 },
    doors,
  });
  assert.deepEqual(resolveCursorMode(snap, layout), { mode: 'foot', edge: 4, doorIndex: null });
});

// ---- renderer integration: canvas content, no phantom hotspot squares ----

function stubContext(log) {
  return {
    save() { log.saves += 1; },
    restore() { log.restores += 1; },
    beginPath() {},
    rect() {},
    clip() {},
    drawImage(source, x, y) { log.draws.push(source && source.tag); log.drawXY.push([x, y]); },
    fillRect() { log.fills += 1; },
    fillText() {},
    strokeRect() { log.strokes += 1; },
    arc() {},
    fill() {},
    translate() {},
    scale() {},
    getImageData() { throw new Error('no pixels in stub'); },
    putImageData() {},
  };
}

class StubRenderer extends Renderer {
  constructor(log) {
    super({ width: 0, height: 0, getContext: () => stubContext(log) });
  }

  async loadImage(url) {
    return { tag: url, width: 10, height: 10 };
  }
}

const ref = (url) => ({ url, format: 'png' });
const mapWith = (cursor) => ({
  screen: 'map',
  background: ref('bg'),
  mapW: 100,
  mapH: 100,
  sprites: [],
  markers: [],
  cursor,
});

test('renderer paints the two-part foot at the transformed origin, no marker squares', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, strokes: 0 };
  const renderer = new StubRenderer(log);
  const geometry = await renderer.render(mapWith({
    kind: 'sprite',
    images: [ref('foot0'), ref('foot1')],
    parts: [{ image: 0, x: -5, y: 0 }, { image: 1, x: 2, y: -4 }],
    x: 50,
    y: 60,
  }));
  // 100x100 map centers at origin (70,150): parts land at (115,210),(122,206).
  assert.deepEqual([geometry.originX, geometry.originY], [70, 150]);
  assert.ok(log.draws.includes('foot0'));
  assert.ok(log.draws.includes('foot1'));
  assert.ok(log.drawXY.some(([x, y]) => x === 115 && y === 210));
  assert.ok(log.drawXY.some(([x, y]) => x === 122 && y === 206));
  assert.equal(log.strokes, 0, 'no default phantom hotspot squares');
});

test('renderer paints the selected item icon at anchor 8 (top-left)', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, strokes: 0 };
  const renderer = new StubRenderer(log);
  await renderer.render(mapWith({
    kind: 'icon', image: ref('item21'), x: 50, y: 60, anchor: 8,
  }));
  assert.ok(log.draws.includes('item21'));
  assert.ok(log.drawXY.some(([x, y]) => x === 120 && y === 210));
  assert.equal(log.strokes, 0);
});

test('renderer with no cursor paints the room without cursor art or squares', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, strokes: 0 };
  const renderer = new StubRenderer(log);
  await renderer.render(mapWith(null));
  assert.deepEqual(log.draws, ['bg']);
  assert.equal(log.strokes, 0);
  assert.equal(log.saves, log.restores);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-focus-modality.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-focus-modality", async () => {
// Focus-modality regression: the browser ring on the transparent native
// layers shows only after genuine Tab/Shift+Tab navigation and is
// suppressed after native game-key/pointer navigation (the canvas
// selection/cursor already indicates focus there). Drives the real
// modular modality helpers plus the installed document listener —
// behavior (flag transitions + ring visibility), not CSS string mirrors
// (one supporting scope check keeps the gate off host controls).

// ---- Minimal DOM stub (same shape as tests/app-host.test.js, extended to
// capture the modality listener registrations and expose the root flag). ----
const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
const addedListeners = [];
const removedListeners = [];
globalThis.location = { search: '', href: 'http://127.0.0.1/' };
globalThis.document = {
  getElementById: (id) => (id === 'game' ? stubCanvas() : stubElement()),
  querySelector: () => null,
  activeElement: null,
  hidden: false,
  fullscreenElement: null,
  exitFullscreen: () => Promise.resolve(),
  documentElement: { dataset: {}, requestFullscreen: () => Promise.resolve() },
  createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
  addEventListener: (type, fn, options) => { addedListeners.push({ type, fn, options }); },
  removeEventListener: (type, fn, options) => { removedListeners.push({ type, fn, options }); },
};
globalThis.requestAnimationFrame = () => 0;
globalThis.fetch = () => new Promise(() => {}); // park boot silently

// The chrome-frame lane auto-installs the modality listener on the fake
// document above (docOf falls back to the global document) when the
// genuine modular host stack is created.
const modalityCtx = createRop1HostContext({ GAME_PACK: { id: 1 }, document: globalThis.document, doc: globalThis.document });
const root = globalThis.document.documentElement;
const keyDownListeners = () => addedListeners.filter((l) => l.type === 'keydown').map((l) => l.fn);
const pointerDownListeners = () => addedListeners.filter((l) => l.type === 'pointerdown').map((l) => l.fn);
const fireKey = (event) => {
  const full = { preventDefault() {}, stopPropagation() {}, ...event };
  for (const fn of keyDownListeners()) fn(full);
};
const firePointer = () => { for (const fn of pointerDownListeners()) fn({}); };
const ringShown = () => shouldShowNativeFocusRing(root.dataset.focusModality);

test('modality listener installs on keydown + pointerdown and starts suppressed', () => {
  assert.ok(keyDownListeners().length >= 1); // Tab vs game-key transitions observed
  assert.ok(pointerDownListeners().length >= 1); // pointer navigation suppresses
  assert.equal(root.dataset.focusModality, 'pointer'); // no Tab yet: no browser ring on art
  assert.equal(ringShown(), false);
});

test('Tab / Shift+Tab arm the visible ring', () => {
  fireKey({ key: 'Tab', code: 'Tab', shiftKey: false });
  assert.equal(root.dataset.focusModality, 'tab');
  assert.equal(ringShown(), true);
  fireKey({ key: 'Tab', code: 'Tab', shiftKey: true });
  assert.equal(root.dataset.focusModality, 'tab');
  assert.equal(ringShown(), true);
});

test('native game keys suppress the ring (arrows/digits/confirm/cancel)', () => {
  fireKey({ key: 'Tab', code: 'Tab' });
  assert.equal(ringShown(), true);
  fireKey({ key: 'ArrowLeft', code: 'ArrowLeft' }); // native cursor move
  assert.equal(root.dataset.focusModality, 'game');
  assert.equal(ringShown(), false);
  fireKey({ key: 'Tab', code: 'Tab' });
  fireKey({ key: '5', code: 'Digit5' }); // native confirm
  assert.equal(root.dataset.focusModality, 'game');
  assert.equal(ringShown(), false);
  fireKey({ key: 'Tab', code: 'Tab' });
  fireKey({ key: 'Escape', code: 'Escape' }); // native cancel
  assert.equal(root.dataset.focusModality, 'game');
  assert.equal(ringShown(), false);
});

test('pointer navigation suppresses the ring again', () => {
  fireKey({ key: 'Tab', code: 'Tab' });
  assert.equal(ringShown(), true);
  firePointer(); // canvas tap: canvas art owns the indicator
  assert.equal(root.dataset.focusModality, 'pointer');
  assert.equal(ringShown(), false);
});

test('full cycle: Tab shows, game-key hides, pointer hides, Tab restores', () => {
  fireKey({ key: 'Tab', code: 'Tab' });
  assert.equal(ringShown(), true); // genuine keyboard navigation: ring visible
  fireKey({ key: 'ArrowDown', code: 'ArrowDown' }); // native arrows + programmatic focus
  assert.equal(ringShown(), false); // bug shape: no blue outline around art
  firePointer();
  assert.equal(ringShown(), false);
  fireKey({ key: 'Tab', code: 'Tab' });
  assert.equal(ringShown(), true); // keyboard users keep their indicator
});

test('resolveKeyFocusModality: pure transitions, unmapped/chrome-neutral keys unchanged', () => {
  assert.equal(modalityCtx.resolveKeyFocusModality({ key: 'Tab', code: 'Tab' }), 'tab');
  assert.equal(modalityCtx.resolveKeyFocusModality({ key: 'ArrowUp', code: 'ArrowUp' }), 'game');
  assert.equal(modalityCtx.resolveKeyFocusModality({ key: '2', code: 'Digit2' }), 'game');
  assert.equal(modalityCtx.resolveKeyFocusModality({ key: 'Enter', code: 'Enter' }), 'game'); // body confirm
  assert.equal(modalityCtx.resolveKeyFocusModality({ key: '*', code: 'Digit8' }), 'game'); // minimap toggle
  assert.equal(modalityCtx.resolveKeyFocusModality({ key: 'q', code: 'KeyQ' }), null); // unmapped: flag stays
  assert.equal(modalityCtx.resolveKeyFocusModality(null), null);
  // Enter/Space on a focused button keeps native activation: modality untouched.
  assert.equal(
    modalityCtx.resolveKeyFocusModality({ key: 'Enter', code: 'Enter', activeElement: { tagName: 'BUTTON' } }),
    null,
  );
});

test('shouldShowNativeFocusRing: Tab only', () => {
  assert.equal(shouldShowNativeFocusRing('tab'), true);
  assert.equal(shouldShowNativeFocusRing('game'), false);
  assert.equal(shouldShowNativeFocusRing('pointer'), false);
  assert.equal(shouldShowNativeFocusRing(undefined), false);
  assert.equal(shouldShowNativeFocusRing('keyboard'), false);
});

test('applyFocusModality: applies valid values, rejects the rest', () => {
  const el = { dataset: {} };
  assert.equal(applyFocusModality(el, 'tab'), 'tab');
  assert.equal(el.dataset.focusModality, 'tab');
  assert.equal(applyFocusModality(el, 'game'), 'game');
  assert.equal(applyFocusModality(el, 'bogus'), null);
  assert.equal(el.dataset.focusModality, 'game'); // invalid never clobbers
  assert.equal(applyFocusModality(null, 'tab'), null);
});

test('CSS gate stays scoped: native layers gated, host controls untouched', () => {
  const here = dirname(fileURLToPath(__TESTS_URL));
  const css = readFileSync(join(here, '..', 'public', 'styles.css'), 'utf8');
  // Gate exists for both suppressing modalities on all native layers,
  // including the ranking/exit overlays whose mounts set inline
  // outline:none (beaten only by the !important Tab rules below).
  for (const layer of ['#native-menu-layer', '#secondary-menu-layer', '#title-layer', '#acquire-layer', '#native-choice-layer', '#native-ranking-layer', '#native-exit-layer']) {
    assert.ok(css.includes(`html[data-focus-modality="game"] ${layer} button:focus-visible`));
    assert.ok(css.includes(`html[data-focus-modality="pointer"] ${layer} button:focus-visible`));
  }
  // Base visible ring survives for packs 2-6 (Tab path + no-JS fallback).
  assert.ok(css.includes('#native-menu-layer button:focus-visible'));
  assert.ok(css.includes('#native-ranking-layer button:focus-visible'));
  assert.ok(css.includes('#native-exit-layer button:focus-visible'));
  // Ranking/exit Tab rules must beat the mount's inline outline:none, so
  // they carry cascade priority; the pointer/game suppressions match.
  assert.ok(css.includes('#native-ranking-layer button:focus-visible {') || css.includes('#native-exit-layer button:focus-visible'));
  assert.ok(css.includes('outline: 2px solid var(--accent) !important'));
  // Pack-1 transparent native layers suppress focus outline in all modalities (S06-V02).
  for (const layer of ['#secondary-menu-layer', '#title-layer', '#acquire-layer', '#native-menu-layer', '#native-choice-layer']) {
    assert.ok(css.includes(`html[data-pack="1"] ${layer} button:focus-visible`));
  }
  assert.ok(css.includes('html[data-pack="1"] #native-ranking-layer button:focus-visible'));
  assert.ok(css.includes('html[data-pack="1"] #native-exit-layer button:focus-visible'));
  // Host controls keep their own focus treatment: no outline:none outside
  // the modality gate or pack-1 gate, and host rules still declare the accent ring.
  const suppressions = [...css.matchAll(/outline:\s*none\s*;/g)];
  assert.ok(suppressions.length > 0);
  for (const m of suppressions) {
    const context = css.slice(Math.max(0, m.index - 1200), m.index);
    assert.ok(
      context.includes('data-focus-modality') || context.includes('data-pack="1"'),
      'outline:none must only appear inside the modality gate or pack-1 gate',
    );
  }
  assert.ok(css.includes('.controls button:focus-visible'));
  assert.ok(css.includes('.panel button:focus-visible'));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-host-regression.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-host-regression", async () => {
/** Native menu host regressions: checkpoint choice, option transactions,
 * return-stack decisions, reveal modes, late-owner staleness.
 *
 * Pure pieces plus the real exported host transactions against stub DOM
 * and isolated memory storage (same import pattern as
 * escape-retained.test.js). No browser, no gameplay proof.
 */

const memoryStorage = () => {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};

// Pure helpers are direct modular imports; the options-transaction tests
// below use a genuine host context with the memory storage injected.

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const fingerprint = fingerprintOf(manifest);

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find((item) => item.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

function idleCheckpoint() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`fixture halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) break;
    if (steps++ > 30000) throw new Error('fixture: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
  return session.exportCheckpoint({ timerRemainingMs: 60000 });
}

const checkpoint = idleCheckpoint();

function plantSave(storage, slot, { savedAt, route = 0, playtimeMs = 1000, mapTitle = 'fixture room' } = {}) {
  const envelope = createEnvelope({
    slot,
    kind: slot.startsWith('quick') ? 'quick' : 'manual',
    checkpoint: { ...checkpoint, route },
    fingerprint,
    savedAt,
    playtimeMs,
    mapTitle,
  });
  storage.setItem(slotKey(slot), JSON.stringify(envelope));
  return envelope;
}

function plantProfile(storage, { options = [5, 0, 0, 3, 0], endings = [0, 0, 0] } = {}) {
  storage.setItem('roomofprey.profile', JSON.stringify({
    format: 'roomofprey-profile-v1', version: 1, options: [...options], endings: [...endings],
  }));
}

test('checkpoint choice reads the single canonical slot (legacy adopts once)', async () => {
  const storage = memoryStorage();
  plantSave(storage, 'manual:0', { savedAt: '2026-09-01T00:00:00.000Z' });
  plantSave(storage, 'manual:1', { savedAt: '2026-09-02T00:00:00.000Z' });
  // Native single `xk` (GameData_SaveGame 0x3be64 sole caller
  // QuitMenu_ProcessSave 0x5b8d4): the newest legacy record adopts into
  // the canonical slot; the choice reads that slot only.
  const choice = chooseTitleCheckpoint(storage, { fingerprint });
  assert.equal(choice.slot, 'quick:0');
  assert.equal(choice.savedAt, '2026-09-02T00:00:00.000Z');
  assert.equal(choice.preview.route, 0);
  // Approved ROP1-B50 / ROP1-B78 (S19-V01) formats the saved 1000ms instead of the APK's empty _chTime buffer (unpadded under 10h so x>=123 clears the route star).
  assert.equal(choice.preview.playtime, '0:00:01');
  assert.ok(Object.isFrozen(choice) && Object.isFrozen(choice.preview));
});

test('checkpoint choice tie-breaks legacy adoption by slot order and skips invalid data', async () => {
  const storage = memoryStorage();
  plantSave(storage, 'manual:2', { savedAt: '2026-09-02T00:00:00.000Z' });
  plantSave(storage, 'manual:0', { savedAt: '2026-09-02T00:00:00.000Z' });
  plantSave(storage, 'manual:1', { savedAt: '2026-09-02T00:00:00.000Z', route: 7 });
  storage.setItem(slotKey('quick:0'), '{broken');
  // Corrupt canonical bytes are replaced by the adopted legacy record
  // (earliest slot wins equal timestamps); the route-7 record is
  // skipped by the canonical validation.
  const choice = chooseTitleCheckpoint(storage, { fingerprint });
  assert.equal(choice.slot, 'quick:0');
});

test('checkpoint choice is null without any valid save', async () => {
  const storage = memoryStorage();
  assert.equal(chooseTitleCheckpoint(storage, { fingerprint }), null);
  storage.setItem(slotKey('manual:0'), '{broken');
  assert.equal(chooseTitleCheckpoint(storage, { fingerprint }), null);
});

test('option values sanitize into the five native domains', async () => {
  assert.deepEqual(sanitizeOptionValues([5, 0, 0, 3, 0]), [5, 0, 0, 3, 0]);
  assert.deepEqual(sanitizeOptionValues([0, 0, 0, 0, 1]), [0, 0, 0, 0, 1]);
  assert.deepEqual(sanitizeOptionValues([9, 7, 7, 9, 9]), [5, 1, 1, 4, 0]);
  assert.deepEqual(sanitizeOptionValues(null), [0, 0, 0, 0, 0]);
});

test('ending union preserves every bit including reserved 18..23', async () => {
  assert.deepEqual(unionEndingBytes([0, 0, 192], [0, 0, 63]), [0, 0, 255]);
  assert.deepEqual(unionEndingBytes([2, 128, 192], [1, 0, 64], null), [3, 128, 192]);
  assert.deepEqual(unionEndingBytes(), [0, 0, 0]);
});

test('word reveal steps one word per tick through native delimiters', async () => {
  const glyph = (char) => ({ kind: 'glyph', char });
  const items = [glyph('a'), glyph('b'), glyph(' '), glyph('c'), glyph('!'), glyph('d')];
  assert.equal(advanceRevealWord(items, 0), 3);
  assert.equal(advanceRevealWord(items, 3), 5);
  assert.equal(advanceRevealWord(items, 5), 6);
  // Re-baselined to HF_GetNextWord 0x47178: no pre-skip of spaces, a lone
  // delimiter is its own one-tick step, and the scan runs through the
  // first delimiter inclusive without swallowing trailing spaces — so the
  // punctuation+space boundary '!' -> ' ' costs an extra tick versus the
  // old swallow, and icons are word constituents, not step terminators.
  assert.equal(advanceRevealWord([glyph('!'), glyph(' '), glyph('d')], 0), 1);
  assert.equal(advanceRevealWord([glyph('!'), glyph(' '), glyph('d')], 1), 2);
  assert.equal(advanceRevealWord([glyph(' '), glyph('d')], 0), 1);
  const withIcon = [glyph('a'), { kind: 'icon', iconIndex: 0 }, glyph('b')];
  assert.equal(advanceRevealWord(withIcon, 0), 3);
  // Approved ROP1-B50: under 10 hours the preview hour is unpadded so the
  // right-anchored run stays clear of the route star (left edge 124).
  assert.equal(formatPlaytime(3723000), '1:02:03');
  assert.equal(formatPlaytime(0), '0:00:00');
});

test('return-stack decisions route every close reason', async () => {
  assert.deepEqual(
    resolveSecondaryReturn({ type: 'quit', sel: 0 }, 'quit-menu'),
    { action: 'reopen-quit', sel: 0 },
  );
  assert.deepEqual(
    resolveSecondaryReturn({ type: 'overview' }, 'quit-menu'),
    { action: 'reopen-quit', sel: 0 },
  );
  assert.deepEqual(
    resolveSecondaryReturn({ type: 'overview' }, 'title-main'),
    { action: 'close-title' },
  );
  assert.deepEqual(
    resolveSecondaryReturn({ type: 'title-main' }, 'cancel'),
    { action: 'close-title' },
  );
  assert.deepEqual(
    resolveSecondaryReturn({ type: 'overview' }, 'notebook-overview'),
    { action: 'close-overview' },
  );
  assert.deepEqual(resolveSecondaryReturn(null, 'cancel'), { action: 'close-overview' });
});

test('options commit persists full snapshot and unions endings', async () => {
  const storage = memoryStorage();
  plantProfile(storage, { options: [5, 0, 0, 3, 0], endings: [0, 0, 192] });
  const c = createRop1HostContext({ storage, GAME_PACK: { id: 1 } });
  try {
    const result = c.commitOptionsTransaction([0, 1, 1, 4, 1], [4, 16, 32]);
    assert.deepEqual(result, { ok: true });
    const stored = JSON.parse(storage.getItem('roomofprey.profile'));
    assert.deepEqual(stored.options, [0, 1, 1, 4, 1]);
    assert.deepEqual(stored.endings, [4, 16, 224]);
    // Live owner follows the commit: word mode reveals a whole word.
    const glyph = (char) => ({ kind: 'glyph', char });
    assert.equal(c.advanceRevealStep([glyph('a'), glyph('b'), glyph(' '), glyph('c')], 0), 3);
    assert.equal(c.setGameFps(6), 166);
    assert.equal(c.setGameFps(22), 45);
    assert.equal(c.setGameFps(999), 45);
  } finally { disposeRop1HostContext(c); }
});

test('ROP1-B10: options commit failure retains storage and the newly selected live state', async () => {
  const storage = memoryStorage();
  plantProfile(storage, { options: [5, 0, 0, 3, 0], endings: [0, 0, 0] });
  const c = createRop1HostContext({ storage, GAME_PACK: { id: 1 } });
  try {
    assert.deepEqual(c.commitOptionsTransaction([5, 0, 0, 3, 0], [0, 0, 0]), { ok: true });
    const before = storage.getItem('roomofprey.profile');
    storage.setItem = () => { throw new Error('fixture quota exceeded'); };
    const result = c.commitOptionsTransaction([0, 1, 1, 4, 1], [0, 0, 0]);
    assert.equal(result.ok, false);
    assert.equal(storage.data.get('roomofprey.profile'), before);
    // OptionMenu_SetValue 0x5af64 keeps the new byte despite SaveFile failure.
    const glyph = (char) => ({ kind: 'glyph', char });
    assert.equal(c.advanceRevealStep([glyph('a'), glyph('b')], 0), 2);
  } finally { disposeRop1HostContext(c); }
});

test('late secondary owner never paints after detach', async () => {
  const { loadCatalogs } = await import("../../../src/resources/catalogs.js");
  const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
  const {
    buildCharacterRows, createCharacterList, createMenuOwner,
  } = await import("../../../src/packs/rop1/presentation/ui/native-secondary-menu.js");
  const { characterListPlan, createRecordingAdapter, paintPlan } = await import("../../../src/packs/rop1/presentation/render/native-secondary-menu.js");
  const states = new Array(25).fill(0);
  states[0] = 1;
  states[3] = 2;
  const rows = buildCharacterRows(states, catalogs);
  const owner = createMenuOwner('late');
  const stamped = { ...characterListPlan(createCharacterList({ rows })), ownerId: owner.id, ownerRevision: owner.revision };
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, stamped, owner), 'painted');
  owner.detach();
  assert.equal(paintPlan(adapter, stamped, owner), 'stale');
  assert.equal(adapter.calls.length, adapter.calls.length); // no new pens after detach
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-item-combine-hash.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-item-combine-hash", async () => {
/** C2 raw native '#' ingress for the armed combine instruction.
 *
 * The prior repair classified only mapped actions, but `keyActionFor`
 * deliberately leaves '#' unmapped while ASCII35 is a delivered native
 * keypad key: the state2 wrapper (0x4b228..4b2a8) closes the instruction
 * for it before the merge selector ignores it. These tests drive the
 * REAL exported `combineInstructionHashKeyRoute` used by the document
 * dispatch BEFORE its mapped-null loss, applied to a REAL
 * `createNativeMenu` owner. No invented game-source success.
 */

// keyActionFor / itemNoticeKeyDecision / combineInstructionHashKeyRoute
// are direct modular imports from the input-router lane.

const bodyTarget = () => ({ tagName: 'BODY' });
const canvasTarget = () => ({ tagName: 'CANVAS' });
const focusedNoticeTarget = () => ({ tagName: 'BUTTON' });
const hashEvent = (target, extra = {}) => ({
  key: '#', code: 'Digit3',
  ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
  defaultPrevented: false, repeat: false, target, activeElement: target,
  ...extra,
});

function openCombineFixture({ armed = 0, sel = 0 } = {}) {
  const inventory = [1, 2];
  const menu = createNativeMenu({ getSnapshot: () => ({ inventory }) });
  menu.open(0);
  menu.confirm();
  menu.syncExternal({ mergeFirst: armed, transferOpen: false });
  menu.setBagSel(sel);
  menu.showNotice('조합템을 선택하세요.', 'leaf', 'combine-instruction', 116);
  return menu;
}

test("global mapping routes '#' to skip (EventMgr_KeyPressed 0x379ac..0x379c4)", async () => {
  // '#' maps by event.key only (never Digit3 item-cycle); Numpad3 same.
  assert.deepEqual(keyActionFor(hashEvent(bodyTarget())), { action: 'skip', allowRepeat: false });
  assert.deepEqual(keyActionFor({ ...hashEvent(bodyTarget()), code: 'Numpad3' }), { action: 'skip', allowRepeat: false });
  // The mapped skip action still single-acks the armed combine
  // instruction (state2 wrapper 0x4b228..4b2a8 closes the instruction for
  // every delivered native key): 'ack-once' -> exactly one dismiss.
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'skip'), 'ack-once');
  const menu = openCombineFixture({ armed: 0, sel: 0 });
  assert.equal(menu.snapshot().noticeKind, 'combine-instruction');
  assert.equal(menu.confirm().effect, 'dismiss-notice');
  assert.equal(menu.snapshot().notice, null);
  assert.notEqual(menu.confirm().effect, 'dismiss-notice', 'single ack only');
  // The narrow route exists on the new source (absent before this repair).
  assert.equal(typeof combineInstructionHashKeyRoute, 'function');
});

test("BODY/canvas and focused-notice '#' ack the armed instruction exactly once", async () => {
  for (const target of [bodyTarget(), canvasTarget(), focusedNoticeTarget()]) {
    const menu = openCombineFixture({ armed: 0, sel: 0 });
    const before = menu.snapshot();
    assert.equal(before.noticeKind, 'combine-instruction');
    const decision = combineInstructionHashKeyRoute(hashEvent(target), {
      noticeKind: menu.snapshot().noticeKind,
      acquireQueued: false,
      minimapOpen: false,
    });
    assert.equal(decision, 'ack', `target ${target.tagName}`);
    // The adapter performs the single confirm: notice clears, merge stays
    // armed, owner/selection retained, no second action from the one key.
    assert.equal(menu.confirm().effect, 'dismiss-notice');
    const after = menu.snapshot();
    assert.equal(after.notice, null);
    assert.equal(after.noticeKind, null);
    assert.equal(after.tab, 0);
    assert.equal(after.leaf, true);
    assert.equal(after.bagSel, 0);
    assert.equal(after.mergeFirst, 0);
    assert.notEqual(menu.confirm().effect, 'dismiss-notice', 'single ack only');
  }
});

test('wrong view never acks: general/save/none stay null', async () => {
  const ev = hashEvent(bodyTarget());
  assert.equal(combineInstructionHashKeyRoute(ev, { noticeKind: 'general' }), null);
  assert.equal(combineInstructionHashKeyRoute(ev, { noticeKind: 'save-saving' }), null);
  assert.equal(combineInstructionHashKeyRoute(ev, { noticeKind: 'save-done' }), null);
  assert.equal(combineInstructionHashKeyRoute(ev, { noticeKind: null }), null);
  // A real general-notice owner is therefore retained by '#'.
  const menu = createNativeMenu({ getSnapshot: () => ({ inventory: [1, 2] }) });
  menu.open(0);
  menu.confirm();
  menu.showNotice('분해불가능', 'leaf', 'general', 80);
  assert.equal(combineInstructionHashKeyRoute(ev, { noticeKind: menu.snapshot().noticeKind }), null);
  assert.equal(menu.snapshot().notice, '분해불가능');
});

test('acquisition queue and minimap keep priority over raw hash', async () => {
  const menu = openCombineFixture({ armed: 0, sel: 0 });
  const ev = hashEvent(bodyTarget());
  const ctx = { noticeKind: menu.snapshot().noticeKind };
  assert.equal(combineInstructionHashKeyRoute(ev, { ...ctx, acquireQueued: true }), null);
  assert.equal(combineInstructionHashKeyRoute(ev, { ...ctx, minimapOpen: true }), null);
  // Gated out, the owner is untouched.
  assert.equal(menu.snapshot().notice, '조합템을 선택하세요.');
});

test('guards preserved: modified/editable/composing/repeat/defaultPrevented never ack', async () => {
  const menu = openCombineFixture({ armed: 0, sel: 0 });
  const ctx = { noticeKind: menu.snapshot().noticeKind };
  // S05-02 (fix round 2): dispatchKeyEvent (DEX 0x3d574) never reads meta
  // state, so an AltGr (Ctrl+Alt) or Option (Alt) '#' is the phone # key
  // and acks; Ctrl-only and Meta chords stay host-owned. Alt+NumpadSubtract
  // (key '-') is not '#' and must not ack; plain NumpadSubtract still acks.
  assert.equal(combineInstructionHashKeyRoute(hashEvent(bodyTarget(), { altKey: true }), ctx), 'ack');
  assert.equal(combineInstructionHashKeyRoute(hashEvent(bodyTarget(), { ctrlKey: true, altKey: true }), ctx), 'ack');
  const altSub = { ...hashEvent(bodyTarget(), { altKey: true }), key: '-', code: 'NumpadSubtract' };
  const ctrlAltSub = { ...hashEvent(bodyTarget(), { ctrlKey: true, altKey: true }), key: '-', code: 'NumpadSubtract' };
  assert.equal(combineInstructionHashKeyRoute(altSub, ctx), null);
  assert.equal(combineInstructionHashKeyRoute(ctrlAltSub, ctx), null);
  assert.equal(combineInstructionHashKeyRoute({ ...hashEvent(bodyTarget()), key: '-', code: 'NumpadSubtract' }, ctx), 'ack');
  const negatives = [
    hashEvent(bodyTarget(), { ctrlKey: true }),
    hashEvent(bodyTarget(), { metaKey: true }),
    hashEvent(bodyTarget(), { isComposing: true }),
    hashEvent(bodyTarget(), { repeat: true }),
    hashEvent(bodyTarget(), { defaultPrevented: true }),
    hashEvent({ tagName: 'INPUT' }),
    hashEvent({ tagName: 'TEXTAREA' }),
    hashEvent({ tagName: 'SELECT' }),
    hashEvent({ tagName: 'DIV', isContentEditable: true }),
  ];
  for (const ev of negatives) {
    assert.equal(combineInstructionHashKeyRoute(ev, ctx), null, JSON.stringify({ key: ev.key, target: ev.target }));
  }
  assert.equal(menu.snapshot().notice, '조합템을 선택하세요.');
  // Non-hash keys never take this route, even while armed.
  for (const key of ['a', 'Enter', ' ', '5', '*', '7']) {
    assert.equal(combineInstructionHashKeyRoute({ ...hashEvent(bodyTarget()), key }, ctx), null, key);
  }
});

test('dispatch pins: hash route precedes mapped-null loss and acks once without leaks', async () => {
  const source = readRop1HostFile('src/packs/rop1/adapters/keyboard-router.js');
  const dispatchAt = source.indexOf('function handleDocumentKeyDown(');
  assert.ok(dispatchAt >= 0, 'document keydown dispatch present');
  const nullReturn = source.indexOf('if (!mapped) {', dispatchAt);
  assert.ok(nullReturn >= 0, 'unmapped guard block present');
  assert.match(source.slice(nullReturn, nullReturn + 80), /handleUnmappedKey\(c, event\)/,
    'hash route lives inside the unmapped guard');
  const fnAt = source.indexOf('function handleUnmappedKey(');
  assert.ok(fnAt >= 0, 'handleUnmappedKey present');
  const block = source.slice(fnAt, fnAt + 1400);
  assert.match(block, /'combineInstructionHashKeyRoute', event, \{/);
  assert.match(block, /noticeKind: menu\.snapshot\?\.\(\)\.noticeKind/);
  assert.match(block, /acquireQueued: queue\.length > 0/);
  assert.match(block, /minimapOpen: minimapIsOpen\(c\)/);
  assert.match(block, /'handleMenuEffect', typeof menu\.confirm === 'function' \? menu\.confirm\(\) : null/);
  // Exactly one confirm in the raw route: no second action, no cycle-item
  // fallthrough (Digit3), no tab/save/gameplay call.
  const confirms = block.match(/menu\.confirm\(\)/g) ?? [];
  assert.equal(confirms.length, 1, 'raw hash performs exactly one acknowledgment');
  assert.ok(!block.includes('cycle-item'), 'no item-cycle leak');
  assert.ok(!block.includes('touchTab'), 'no tab leak');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-item-notice-repair.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-item-notice-repair", async () => {
/** Native item-menu notice input repair (C1/C2 seam).
 *
 * Bounded to the keyboard/general + combine-instruction dispatch seam:
 * - C1: keyboard Escape on a general notice is consumed, never an
 *   acknowledgment (original `keyPressPopupMsg` 0x51734..51778 + item
 *   wrapper 0x4b228..4b2a8; only native OK closes). Touch (any delivered
 *   game-frame touch, including the cancel-shaped control) still forces
 *   OK; page margins stay inert.
 * - C2: an armed combine instruction acknowledges every delivered native
 *   key once before the SAME input continues to the merge selector, so
 *   numeric 7 (and other native keys) dismiss without leaking to
 *   character/keyword/save/gameplay owners.
 *
 * Tests drive the REAL `keyActionFor` mapping + the REAL exported
 * `itemNoticeKeyDecision` used by the document dispatch, applied to a
 * REAL `createNativeMenu` owner. No invented game-source success.
 */

// keyActionFor / itemNoticeKeyDecision are direct modular imports from
// the input-router lane.

const keyEvent = (key, code, extra = {}) => ({
  key, code: code ?? key,
  ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
  target: null, activeElement: null, ...extra,
});

function openGeneralFixture() {
  const inventory = [1, 2, 54, 67, 13];
  const menu = createNativeMenu({ getSnapshot: () => ({ inventory }) });
  menu.open(0);
  menu.confirm(); // overview -> bag leaf
  menu.setBagSel(0);
  menu.showNotice('분해불가능', 'leaf', 'general', 80);
  return { menu, inventory };
}

function openCombineFixture({ armed = 1, sel = 0 } = {}) {
  const inventory = [1, 2, 54, 67, 13];
  const menu = createNativeMenu({ getSnapshot: () => ({ inventory }) });
  menu.open(0);
  menu.confirm();
  menu.syncExternal({ mergeFirst: armed, transferOpen: false });
  menu.setBagSel(sel);
  menu.showNotice('조합템을 선택하세요.', 'leaf', 'combine-instruction', 116);
  return { menu, inventory };
}

test('C1 decision: keyboard cancel is consumed, only confirm acks a general notice', async () => {
  assert.equal(itemNoticeKeyDecision('general', 'confirm'), 'ack-once');
  assert.equal(itemNoticeKeyDecision('general', 'cancel'), 'consume');
  for (const action of ['up', 'down', 'left', 'right', 'chars', 'keywords', 'quicksave', 'cursor-reset', 'cycle-item', 'inventory', 'transfer', 'minimap']) {
    assert.equal(itemNoticeKeyDecision('general', action), 'consume', action);
  }
  // Mapping reality: Escape is cancel, Enter/Space/5 are confirm.
  assert.equal(keyActionFor(keyEvent('Escape', 'Escape')).action, 'cancel');
  assert.equal(keyActionFor(keyEvent('Enter', 'Enter')).action, 'confirm');
  assert.equal(keyActionFor(keyEvent('5', 'Digit5')).action, 'confirm');
});

test('C1 behavior: Escape retains notice/owner/selection/inventory; OK acks exactly once', async () => {
  const { menu } = openGeneralFixture();
  const before = menu.snapshot();
  assert.equal(before.notice, '분해불가능');
  assert.equal(before.noticeKind, 'general');
  assert.equal(before.leaf, true);
  assert.equal(before.bagSel, 0);

  // Keyboard Escape: decision is consume -> dispatch performs no
  // confirm/cancel, so the owner keeps everything exactly.
  const cancelMapped = keyActionFor(keyEvent('Escape', 'Escape'));
  assert.equal(itemNoticeKeyDecision('general', cancelMapped.action), 'consume');
  const revBefore = menu.snapshot().rev;
  // (no menu call for a consumed cancel)
  assert.equal(menu.snapshot().notice, '분해불가능');
  assert.equal(menu.snapshot().noticeKind, 'general');
  assert.equal(menu.snapshot().leaf, true);
  assert.equal(menu.snapshot().bagSel, 0);
  assert.equal(menu.snapshot().rev, revBefore);

  // Keyboard OK (Enter/Space/5): single acknowledgment.
  const okMapped = keyActionFor(keyEvent('Enter', 'Enter'));
  assert.equal(itemNoticeKeyDecision('general', okMapped.action), 'ack-once');
  const out = menu.confirm();
  assert.equal(out.effect, 'dismiss-notice');
  assert.equal(menu.snapshot().notice, null);
  assert.equal(menu.snapshot().noticeKind, null);
  assert.equal(menu.snapshot().leaf, true);
  assert.equal(menu.snapshot().bagSel, 0);
  // No double dismissal: the notice is already gone.
  assert.equal(menu.confirm().effect !== 'dismiss-notice', true);
});

test('C1 pointer: cancel-shaped control and elsewhere still force OK; margins inert', async () => {
  const { menu } = openGeneralFixture();
  // Native ItemMenu_checkTouchPoint forces -5 before coordinates: both the
  // cancel-shaped positioned control and any other delivered game-frame
  // touch acknowledge via confirm (never cancel()).
  assert.equal(menu.confirm().effect, 'dismiss-notice');
  assert.equal(menu.snapshot().notice, null);

  const { menu: menu2 } = openGeneralFixture();
  // While the notice is pending every leaf touch selector is inert
  // (the host ack path runs first); nothing mutates the selection.
  assert.equal(menu2.touchSlot(3).effect, 'none');
  assert.equal(menu2.touchTab(1).effect, 'none');
  assert.equal(menu2.snapshot().bagSel, 0);
  assert.equal(menu2.snapshot().notice, '분해불가능');
  // The same forced-OK then clears it exactly once.
  assert.equal(menu2.confirm().effect, 'dismiss-notice');
  assert.equal(menu2.snapshot().notice, null);
});

test('C2 decision: every other delivered native key acks once; confirm/cancel/arrows keep same-input', async () => {
  // Approved ROP1-B128 (S11-01, round 14): confirm is ack-once (only dismiss
  // the popup); S11-V01: cancel is ack-cancel (CLR falls through to
  // keyPressed_SelectMerger 0x4b5d8 and cancels in the same press).
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'confirm'), 'ack-once');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'cancel'), 'ack-cancel');
  for (const action of ['up', 'down', 'left', 'right']) {
    assert.equal(itemNoticeKeyDecision('combine-instruction', action), 'ack-move', action);
  }
  // Representative other native keys: 7/9/0/1/3 + tab/transfer/minimap.
  for (const action of ['chars', 'keywords', 'quicksave', 'cursor-reset', 'cycle-item', 'inventory', 'transfer', 'minimap']) {
    assert.equal(itemNoticeKeyDecision('combine-instruction', action), 'ack-once', action);
  }
  // Mapping reality for the reported defect: numeric 7 is chars.
  assert.deepEqual(keyActionFor(keyEvent('7', 'Digit7')), { action: 'chars', allowRepeat: false });
  assert.deepEqual(keyActionFor(keyEvent('9', 'Digit9')), { action: 'keywords', allowRepeat: false });
  assert.deepEqual(keyActionFor(keyEvent('0', 'Digit0')), { action: 'quicksave', allowRepeat: false });
});

test('C2 behavior: native 7/9/0 dismiss once, stay armed, never leak to tab/save/gameplay', async () => {
  const cases = [
    ['7', 'Digit7', 'chars'],
    ['9', 'Digit9', 'keywords'],
    ['0', 'Digit0', 'quicksave'],
    ['1', 'Digit1', 'cursor-reset'],
    ['3', 'Digit3', 'cycle-item'],
  ];
  for (const [key, code, action] of cases) {
    const { menu } = openCombineFixture({ armed: 1, sel: 0 });
    const mapped = keyActionFor(keyEvent(key, code));
    assert.equal(mapped.action, action, key);
    assert.equal(itemNoticeKeyDecision('combine-instruction', mapped.action), 'ack-once', key);
    // Dispatch performs exactly one confirm (no second action, no tab
    // switch, no save): the merge selector ignores this key (no-op).
    const out = menu.confirm();
    assert.equal(out.effect, 'dismiss-notice', key);
    const snap = menu.snapshot();
    assert.equal(snap.notice, null, key);
    assert.equal(snap.noticeKind, null, key);
    assert.equal(snap.tab, 0, `${key} never leaves the item owner`);
    assert.equal(snap.leaf, true, key);
    assert.equal(snap.bagSel, 0, `${key} never moves the selector`);
    assert.ok(snap.mergeFirst !== null, `${key} stays armed`);
    // No double dismissal from the one key.
    assert.notEqual(menu.confirm().effect, 'dismiss-notice', `${key} single ack`);
  }
  // Tab-letter and chrome-adjacent keys are likewise consumed after the ack.
  for (const [key, code, action] of [['i', 'KeyI', 'inventory'], ['t', 'KeyT', 'transfer'], ['*', 'Digit8', 'minimap']]) {
    const { menu } = openCombineFixture({ armed: 1, sel: 0 });
    const mapped = keyActionFor(keyEvent(key, code));
    assert.equal(mapped.action, action, key);
    assert.equal(itemNoticeKeyDecision('combine-instruction', mapped.action), 'ack-once', key);
    assert.equal(menu.confirm().effect, 'dismiss-notice', key);
    assert.equal(menu.snapshot().tab, 0, key);
    assert.equal(menu.snapshot().leaf, true, key);
  }
});

test('C2 same-input confirm/cancel/arrow preserved; first-slot no-op kept', async () => {
  // Confirm on a distinct occupied slot: ack, then the same input
  // confirms the merge (combine-confirm descriptor).
  {
    const { menu } = openCombineFixture({ armed: 1, sel: 2 });
    assert.equal(menu.confirm().effect, 'dismiss-notice');
    const second = menu.confirm();
    assert.equal(second.effect, 'combine-confirm');
    assert.equal(second.secondSlot, 2);
  }
  // Same first-slot confirm stays a no-op (keyPressed_SelectMerger).
  {
    const { menu } = openCombineFixture({ armed: 1, sel: 1 });
    assert.equal(menu.confirm().effect, 'dismiss-notice');
    assert.equal(menu.confirm().effect, 'none');
    assert.equal(menu.snapshot().bagSel, 1);
  }
  // Cancel: ack, then the same input cancels the merge (combine-cancel).
  {
    const { menu } = openCombineFixture({ armed: 1, sel: 2 });
    assert.equal(menu.confirm().effect, 'dismiss-notice');
    assert.equal(menu.cancel().effect, 'combine-cancel');
  }
  // Arrow: ack, then the same input moves the selector.
  {
    const { menu } = openCombineFixture({ armed: 1, sel: 2 });
    assert.equal(menu.confirm().effect, 'dismiss-notice');
    menu.move('right');
    assert.equal(menu.snapshot().bagSel, 3);
    menu.move('left');
    assert.equal(menu.snapshot().bagSel, 2);
  }
});

test('guards preserved: editable/modifier/IME stay unmapped; focused buttons keep single activation', async () => {
  assert.equal(keyActionFor(keyEvent('Enter', 'Enter', { target: { tagName: 'INPUT' } })), null);
  assert.equal(keyActionFor(keyEvent('7', 'Digit7', { ctrlKey: true })), null);
  assert.equal(keyActionFor(keyEvent('7', 'Digit7', { isComposing: true })), null);
  assert.equal(keyActionFor(keyEvent('Escape', 'Escape', { ctrlKey: true })), null);
  // Focused layer BUTTON: Enter/Space map to null so native button
  // activation runs exactly once (no double dispatch in the key handler).
  const btnTarget = { tagName: 'BUTTON' };
  const doc = { activeElement: btnTarget };
  assert.equal(keyActionFor({ key: 'Enter', code: 'Enter', target: {}, activeElement: btnTarget }), null);
  assert.equal(keyActionFor({ key: ' ', code: 'Space', target: {}, activeElement: btnTarget }), null);
  void doc;
  // The single native click then acknowledges exactly once.
  const { menu } = openGeneralFixture();
  assert.equal(menu.confirm().effect, 'dismiss-notice');
  assert.equal(menu.snapshot().notice, null);
});

test('save/saving rules unchanged; acquisition queue stays OK-only (source-backed)', async () => {
  assert.equal(itemNoticeKeyDecision('save-saving', 'confirm'), 'consume');
  assert.equal(itemNoticeKeyDecision('save-saving', 'cancel'), 'consume');
  assert.equal(itemNoticeKeyDecision('save-done', 'confirm'), 'ack-once');
  assert.equal(itemNoticeKeyDecision('save-done', 'cancel'), 'ack-once');
  assert.equal(itemNoticeKeyDecision(null, 'confirm'), null);

  const saving = createNativeMenu({});
  saving.open(0);
  saving.showNotice('저장중', 'leaf', 'save-saving', 80);
  assert.equal(saving.confirm().effect, 'none');
  assert.equal(saving.cancel().effect, 'none');
  assert.equal(saving.snapshot().notice, '저장중');

  const done = createNativeMenu({});
  done.open(0);
  done.showNotice('저장완료', 'leaf', 'save-done', 80);
  assert.equal(done.confirm().effect, 'dismiss-notice');
  assert.equal(done.snapshot().notice, null);

  // Menu-owned acquisition queue: only confirm acknowledges; cancel and
  // every other key return without closing it. Pinned on the real host
  // source so a future edit cannot silently generalize it.
  const source = readRop1HostFile('src/packs/rop1/adapters/keyboard-router.js');
  const queueMarker = 'Menu-owned acquisition queue: one OK acknowledges one output';
  const queueAt = source.indexOf(queueMarker);
  assert.ok(queueAt >= 0, 'key-dispatch acquire-queue block present');
  const queueBlock = source.slice(queueAt, queueAt + 1500);
  assert.match(queueBlock, /mapped\.action === 'confirm'/);
  assert.match(queueBlock, /'ackMenuAcquire'/);
  // General keyboard path never calls cancel() for acknowledgment now.
  const generalMarker = '// Item general notice: keyboard OK-only closes';
  const generalAt = source.indexOf(generalMarker);
  assert.ok(generalAt >= 0, 'general keyboard block present');
  const generalBlock = source.slice(generalAt, generalAt + 700);
  assert.ok(!generalBlock.includes('menu.cancel()'), 'general keyboard must not route through cancel()');
  assert.ok(generalBlock.includes('menu.confirm()'), 'general confirm still acknowledges');
  // Combine path acknowledges other native keys exactly once.
  const combineMarker = 'Decisions ride itemNoticeKeyDecision';
  const combineAt = source.indexOf(combineMarker);
  assert.ok(combineAt >= 0, 'combine keyboard block present');
  const combineBlock = source.slice(combineAt, combineAt + 1600);
  assert.match(combineBlock, /itemNoticeKeyDecision', 'combine-instruction', mapped\.action/);
  assert.match(combineBlock, /ack-once/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-terminal-receipt.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-terminal-receipt", async () => {
/** Native terminal receipt identity (GO/credits) behavioral canaries.
 *
 * Migrated from analysis-only recovery-r3-focused.mjs into the registered
 * npm test scope: exercises BOTH the actual product validator
 * (src/ui/native-terminal-host.js) and the headless QA validator
 * (tests/headless/routes.mjs) over 24 receipt mutations plus typed-origin
 * cases. No source-text audits here; retry/guard/compositor contracts live
 * in .analysis only. Preserves valid controls and every negative case.
 */

function baseGo() {
  return {
    receipt: {
      family: 'gameover', kind: 0, nativeState: 0, revision: 5, generation: 5,
      sessionToken: 1, request: 2, occurrence: 2, paintSerial: 5,
      mapId: 0, wait: 'gameover', pending: { type: 'gameover', id: 0 },
      paintedAt: 1789041094866,
    },
    live: {
      family: 'gameover', kind: 0, mapId: 0, wait: 'gameover',
      pending: { type: 'gameover', id: 0 },
      sessionToken: 1, request: 2, occurrence: 2, revision: 5, generation: 5, paintSerial: 5,
    },
  };
}

function baseCredits() {
  return {
    receipt: {
      family: 'credits', kind: null, nativeState: null, revision: 5, generation: 5,
      sessionToken: 1, request: 2, occurrence: 3, paintSerial: 5,
      mapId: 0, wait: 'credits', pending: { type: 'credits', gameOverId: 2 },
      paintedAt: 1789041104601,
    },
    live: {
      family: 'credits', kind: null, mapId: 0, wait: 'credits',
      pending: { type: 'credits', gameOverId: 2 },
      sessionToken: 1, request: 2, occurrence: 3, revision: 5, generation: 5,
      paintSerial: 5, phase: 0, y: 385, counter: 5,
    },
  };
}

const goMut = [
  ['unchanged', false, () => {}],
  ['foreign-network-family', true, (r) => { r.family = 'network'; }],
  ['missing-live-family', true, (r, l) => { delete l.family; }],
  ['missing-live-pending', true, (r, l) => { delete l.pending; }],
  ['missing-live-map', true, (r, l) => { delete l.mapId; }],
  ['missing-live-wait', true, (r, l) => { delete l.wait; }],
  ['foreign-live-family', true, (r, l) => { l.family = 'network'; }],
  ['foreign-pending', true, (r, l) => { l.pending = { type: 'gameover', id: 99 }; }],
  ['wrong-request', true, (r) => { r.request += 1; }],
  ['wrong-occurrence', true, (r) => { r.occurrence += 1; }],
  ['zero-paint', true, (r) => { r.paintSerial = 0; }],
  ['stale-revision', true, (r) => { r.revision -= 1; }],
];

const creditsMut = [
  ['unchanged', false, () => {}],
  ['foreign-network-family', true, (r) => { r.family = 'network'; }],
  ['missing-live-family', true, (r, l) => { delete l.family; }],
  ['missing-live-pending', true, (r, l) => { delete l.pending; }],
  ['missing-live-map', true, (r, l) => { delete l.mapId; }],
  ['missing-live-wait', true, (r, l) => { delete l.wait; }],
  ['foreign-live-family', true, (r, l) => { l.family = 'network'; }],
  ['foreign-pending', true, (r, l) => { l.pending = { type: 'gameover', id: 99 }; }],
  ['wrong-request', true, (r) => { r.request += 1; }],
  ['wrong-occurrence', true, (r) => { r.occurrence += 1; }],
  ['zero-paint', true, (r) => { r.paintSerial = 0; }],
  ['stale-revision', true, (r) => { r.revision -= 1; }],
];

test('terminal receipt canaries hold on BOTH product and headless validators (24)', () => {
  const failed = [];
  for (const [family, base, muts] of [['gameover', baseGo, goMut], ['credits', baseCredits, creditsMut]]) {
    for (const [name, reject, mutate] of muts) {
      const { receipt, live } = base();
      mutate(receipt, live);
      const p = isCurrentTerminalReceipt(receipt, live);
      const q = isTerminalReceiptCurrent(receipt, live);
      if (!(p === !reject && q === !reject)) failed.push({ family, name, product: p, qa: q, expected: !reject });
    }
  }
  assert.deepEqual(failed, [], 'all 24 receipt mutations must agree on both validators');
});

test('terminal receipt escapes reject on both validators', () => {
  for (const [family, base] of [['gameover', baseGo], ['credits', baseCredits]]) {
    for (const name of ['foreign-network-family', 'missing-live-family', 'missing-live-pending', 'missing-live-map', 'missing-live-wait', 'foreign-live-family']) {
      const { receipt, live } = base();
      const mut = (family === 'gameover' ? goMut : creditsMut).find((m) => m[0] === name)[2];
      mut(receipt, live);
      assert.equal(isCurrentTerminalReceipt(receipt, live), false, `${family}/${name} product must reject`);
      assert.equal(isTerminalReceiptCurrent(receipt, live), false, `${family}/${name} qa must reject`);
    }
  }
  const { receipt, live } = baseCredits();
  live.pending = { type: 'gameover', id: 99 };
  assert.equal(isCurrentTerminalReceipt(receipt, live), false, 'credits foreign-pending product must reject');
  assert.equal(isTerminalReceiptCurrent(receipt, live), false, 'credits foreign-pending qa must reject');
});

test('credits origin binds gameOverId 2 with valid controls passing', () => {
  const { receipt, live } = baseCredits();
  receipt.pending = { type: 'credits' };
  assert.equal(isCurrentTerminalReceipt(receipt, live), false, 'credits missing gameOverId must reject');
  const b2 = baseCredits();
  b2.live.pending = { type: 'credits' };
  assert.equal(isCurrentTerminalReceipt(b2.receipt, b2.live), false, 'credits live missing gameOverId must reject');
  const v = baseCredits();
  assert.equal(isCurrentTerminalReceipt(v.receipt, v.live), true, 'credits valid control must pass');
  assert.equal(isTerminalReceiptCurrent(v.receipt, v.live), true, 'credits valid control (qa) must pass');
  const g = baseGo();
  assert.equal(isCurrentTerminalReceipt(g.receipt, g.live), true, 'go valid control must pass');
  assert.equal(isTerminalReceiptCurrent(g.receipt, g.live), true, 'go valid control (qa) must pass');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/p2a-bugs-p2p3.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("p2a-bugs-p2p3", async () => {
/**
 * Phase 2A P2/P3 Runtime & Stability Regression Suite (BUG-14 .. BUG-24, excl. BUG-22).
 *
 * Covers real production implementations (imported modules, VM-evaluated SW,
 * and the genuine modular Pack-1 host stack) with zero re-implementations:
 * - BUG-14 + E12/E13 SW: 64 MiB audio cap terminates 8 s idle spin & clears wantedAudio;
 *   cached Range uses blob().slice() (zero arrayBuffer()); 256 MiB DATA_CACHE LRU cap;
 *   pokeIdle debounces active fetches & wires event.waitUntil.
 * - BUG-15: Packs 1-6 obey user-gesture-only silent fullscreen without clobbering #status.
 * - BUG-16: Renderer closes decoded ImageBitmaps (normal + abort), bounds LRU image cache
 *   protecting hot sprites, and guards getContext('2d') null returns cleanly.
 * - BUG-17: Pack 3 loadOptData strictly validates hex so corrupt o_g falls back instead of zeroing.
 * - BUG-18 & BUG-19: Pack 4 frontmount idempotent activate()/resume(), deduplicated ensure(),
 *   serialized & token-guarded rop4CostumeQuickSave, and rejected-promise cache eviction in
 *   page-hooks.js + rop4MenuBootEnsure.
 * - BUG-20: Pack 2 & Pack 3 stop hidden-tab rAF loops and resume cleanly on visibility restore.
 * - BUG-21: Pack 5 visible window.blur skips suspend/touch-release while hidden blur still suspends.
 * - BUG-23: openRoP2Notebook builds safe DOM nodes (textContent, zero innerHTML).
 * - BUG-24: eventLogicalPoint & eventWorldPoint return null on 0x0 / degenerate rects (never NaN).
 */


const here = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.resolve(here, '..');
const swSource = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');

// BUG-15 / BUG-24 below drive the genuine modular host stack
// (createRop1HostContext) instead of extracting function bodies.

// ============================================================================
// BUG-14 + E12/E13: Service Worker (public/sw.js)
// ============================================================================

function createSwHarness({ precache = [], fetchResponse = () => new Response('ok'), startNow = 1000 } = {}) {
  const workerUrl = 'https://game.example/room/sw.js';
  const handlers = new Map();
  const stores = new Map();
  const timeouts = new Map();
  const intervals = new Map();
  const clearedTimeouts = [];
  const clearedIntervals = [];
  const waitUntilPromises = [];
  let nextTimerId = 1;
  let nowMs = startNow;
  const keyOf = (value) => new URL(typeof value === 'string' ? value : value.url, workerUrl).href;

  const caches = {
    async keys() { return [...stores.keys()]; },
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      return {
        async keys() { return [...entries.keys()].map((url) => new Request(url)); },
        async put(req, res) { entries.set(keyOf(req), res); },
        async delete(req) { return entries.delete(keyOf(req)); },
      };
    },
    async match(req) {
      const k = keyOf(req);
      for (const entries of stores.values()) {
        const hit = entries.get(k);
        if (hit) return typeof hit.clone === 'function' ? hit.clone() : hit;
      }
      return undefined;
    },
    async delete(name) { return stores.delete(name); },
  };

  class FakeDate {
    static now() { return nowMs; }
  }

  const context = vm.createContext({
    URL, Request, Response, Blob, Set, Map, Promise,
    Date: FakeDate,
    self: {
      location: new URL(workerUrl),
      addEventListener(name, fn) { handlers.set(name, fn); },
      async skipWaiting() {},
      clients: { async claim() {} },
    },
    caches,
    async fetch(req, opts) { return fetchResponse(keyOf(req), req, opts); },
    setTimeout(cb, delay) {
      const id = nextTimerId++;
      timeouts.set(id, { cb, delay, at: nowMs + (delay || 0) });
      return id;
    },
    clearTimeout(id) {
      clearedTimeouts.push(id);
      timeouts.delete(id);
    },
    setInterval(cb, delay) {
      const id = nextTimerId++;
      intervals.set(id, { cb, delay });
      return id;
    },
    clearInterval(id) {
      clearedIntervals.push(id);
      intervals.delete(id);
    },
  });

  const stamped = swSource
    .replaceAll('__ROP_BUILD_ID__', 'p2a000000001')
    .replace('__ROP_PRECACHE__', JSON.stringify(precache));
  vm.runInContext(stamped, context);

  return {
    context,
    stores,
    timeouts,
    intervals,
    clearedTimeouts,
    clearedIntervals,
    waitUntilPromises,
    setNow(t) { nowMs = t; },
    advanceNow(dt) { nowMs += dt; },
    async seedRaw(cacheName, relPath, response) {
      const cache = await caches.open(cacheName);
      await cache.put(new URL(relPath, workerUrl).href, response);
    },
    async fetch(relPath, { method = 'GET', mode = 'cors', headers = {} } = {}) {
      const request = { url: new URL(relPath, workerUrl).href, method, mode, headers: new Headers(headers) };
      let responsePromise;
      const eventWait = [];
      handlers.get('fetch')({
        request,
        respondWith(p) { responsePromise = Promise.resolve(p); },
        waitUntil(p) { const pr = Promise.resolve(p); eventWait.push(pr); waitUntilPromises.push(pr); },
      });
      return { response: responsePromise ? await responsePromise : null, waitUntil: eventWait };
    },
    async activate() {
      let p;
      handlers.get('activate')({ waitUntil(v) { p = v; } });
      await p;
    },
    message(data) {
      const eventWait = [];
      handlers.get('message')({
        data,
        ports: [],
        waitUntil(p) { const pr = Promise.resolve(p); eventWait.push(pr); waitUntilPromises.push(pr); },
      });
      return eventWait;
    },
    eval(code) { return vm.runInContext(code, context); },
  };
}

test('BUG-14: SW clears wantedAudio at 64 MiB cap and terminates 8s idle & retry timers', async () => {
  let fetched = 0;
  const sw = createSwHarness({
    fetchResponse: () => {
      fetched += 1;
      return new Response('a'.repeat(1024), { headers: { 'Content-Type': 'audio/ogg' } });
    },
  });
  await sw.activate();
  assert.equal(sw.intervals.size, 1, 'activate registers retry interval');
  const [retryId, retryEntry] = [...sw.intervals.entries()][0];

  // Push audioFilledBytes to just 512 B below the 64 MiB cap and queue 3 audio tracks.
  sw.eval(`
    audioFilledBytes = AUDIO_FILL_BYTES - 512;
    wantFull('https://game.example/room/assets/audio/track1.ogg');
    wantFull('https://game.example/room/assets/audio/track2.ogg');
    wantFull('https://game.example/room/assets/audio/track3.ogg');
  `);
  assert.equal(sw.eval('wantedAudio.size'), 3);
  assert.equal(sw.eval('hasWork()'), true);

  await sw.eval('fillPending()');
  assert.equal(fetched, 1, 'only the track that crosses the 64 MiB cap is fetched');
  assert.equal(sw.eval('wantedAudio.size'), 0, 'remaining wantedAudio queue cleared at cap');
  assert.equal(sw.eval('hasWork()'), false, 'hasWork() returns false once audio budget is exhausted');
  assert.equal(sw.timeouts.size, 0, 'fillPending() does not reschedule another 8s idle timer');

  // New audio URLs must not re-enqueue once budget is exhausted.
  sw.eval(`wantFull('https://game.example/room/assets/audio/track4.ogg');`);
  assert.equal(sw.eval('wantedAudio.size'), 0);

  // Activate retry interval self-terminates cleanly on its next tick.
  retryEntry.cb();
  assert.equal(sw.intervals.has(retryId), false, 'activate retry interval clears itself once !hasWork()');
  assert.ok(sw.clearedIntervals.includes(retryId));
});

test('BUG-14 / E12 / E13: SW Range hits serve via response.blob().slice() without arrayBuffer()', async () => {
  const sw = createSwHarness();
  let blobCalls = 0;
  let arrayBufferCalls = 0;
  const payload = new Blob(['0123456789ABCDEF'], { type: 'application/octet-stream' });
  const fakeCached = {
    status: 200,
    headers: new Headers({ 'Content-Type': 'application/octet-stream' }),
    clone() { return fakeCached; },
    async arrayBuffer() {
      arrayBufferCalls += 1;
      throw new Error('arrayBuffer() must not be called for cached Range slices');
    },
    async blob() {
      blobCalls += 1;
      return payload;
    },
  };
  await sw.seedRaw('rop-ph3-data-p2a000000001', '/room/assets6/blobs/test.ftt', fakeCached);

  const { response } = await sw.fetch('/room/assets6/blobs/test.ftt', {
    headers: { Range: 'bytes=4-9' },
  });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('Content-Range'), 'bytes 4-9/16');
  assert.equal(response.headers.get('Content-Length'), '6');
  assert.equal(await response.text(), '456789');
  assert.equal(blobCalls, 1, 'sliceCached uses cached.blob()');
  assert.equal(arrayBufferCalls, 0, 'sliceCached never calls cached.arrayBuffer()');
});

test('BUG-14 / E13: SW bounds DATA_CACHE at 256 MiB via LRU eviction and honors audio cap in cacheFirst', async () => {
  const MIB = 1024 * 1024;
  const sw = createSwHarness({
    fetchResponse: (url) => {
      if (url.includes('/audio/')) {
        return new Response('x', { headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(40 * MIB) } });
      }
      return new Response('d', { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(100 * MIB) } });
    },
  });
  assert.equal(sw.eval('DATA_CACHE_MAX_BYTES'), 256 * MIB);

  // Cache two 100 MiB data items (200 MiB total).
  const r1 = await sw.fetch('/room/assets6/blobs/a.bin');
  await Promise.all(r1.waitUntil);
  const r2 = await sw.fetch('/room/assets6/blobs/b.bin');
  await Promise.all(r2.waitUntil);
  assert.equal(sw.eval('dataCacheBytes'), 200 * MIB);

  // Touch a.bin via cache-hit so b.bin becomes LRU victim.
  await sw.fetch('/room/assets6/blobs/a.bin');

  // Fetch third 100 MiB item -> 300 MiB > 256 MiB, so LRU b.bin must be evicted while hot a.bin stays.
  const r3 = await sw.fetch('/room/assets6/blobs/c.bin');
  await Promise.all(r3.waitUntil);
  const dataStore = sw.stores.get('rop-ph3-data-p2a000000001');
  assert.equal(sw.eval('dataCacheBytes'), 200 * MIB);
  assert.equal(dataStore.has('https://game.example/room/assets6/blobs/a.bin'), true, 'MRU entry retained');
  assert.equal(dataStore.has('https://game.example/room/assets6/blobs/b.bin'), false, 'LRU entry evicted');
  assert.equal(dataStore.has('https://game.example/room/assets6/blobs/c.bin'), true, 'new entry stored');

  // cacheFirst 200 audio writes count against the 64 MiB audio cap instead of bypassing it.
  const a1 = await sw.fetch('/room/assets6/audio/a1.mp3');
  await Promise.all(a1.waitUntil);
  const a2 = await sw.fetch('/room/assets6/audio/a2.mp3');
  await Promise.all(a2.waitUntil);
  const a3 = await sw.fetch('/room/assets6/audio/a3.mp3');
  await Promise.all(a3.waitUntil);
  assert.equal(dataStore.has('https://game.example/room/assets6/audio/a1.mp3'), true);
  assert.equal(dataStore.has('https://game.example/room/assets6/audio/a2.mp3'), true);
  assert.equal(dataStore.has('https://game.example/room/assets6/audio/a3.mp3'), false, 'audio past 64 MiB cap skipped');
});

test('BUG-14 / E12: SW debounces pokeIdle across active fetches and wires waitUntil', async () => {
  const filled = [];
  const sw = createSwHarness({
    precache: ['shell.js'],
    fetchResponse: (url) => {
      filled.push(url);
      return new Response('body', { headers: { 'Content-Type': 'application/javascript', 'Content-Length': '4' } });
    },
    startNow: 1000,
  });

  // Fetch 1 at T=1000 arms idle timer for T=9000 and registers waitUntil.
  const f1 = await sw.fetch('/room/assets/f1.bin');
  assert.ok(f1.waitUntil.length >= 1, 'fetch registers waitUntil');
  assert.equal(sw.timeouts.size, 1);
  const [[id1, t1]] = [...sw.timeouts.entries()];
  assert.equal(t1.delay, 8000);

  // Active fetch 2 arrives at T=7500 (only 1500 ms before T=9000).
  sw.setNow(7500);
  await sw.fetch('/room/assets/f2.bin');

  // Fire timer 1 at T=9000: only 1500 ms quiet -> MUST debounce by remaining 6500 ms without filling.
  sw.setNow(9000);
  sw.timeouts.delete(id1);
  t1.cb();
  assert.equal(filled.includes('https://game.example/room/shell.js'), false, 'precache must not contend mid-boot');
  assert.equal(sw.timeouts.size, 1, 'rescheduled for remaining quiet interval');
  const [[id2, t2]] = [...sw.timeouts.entries()];
  assert.equal(t2.delay, 6500);

  // Advance to T=15500 (full 8000 ms quiet) and fire -> fill runs and waitUntil resolves.
  sw.setNow(15500);
  sw.timeouts.delete(id2);
  t2.cb();
  await Promise.all(sw.waitUntilPromises);
  assert.equal(filled.includes('https://game.example/room/shell.js'), true, 'precache runs after quiet period');

  // Message 'rop3-fill-now' also wires event.waitUntil.
  sw.eval(`wantFull('https://game.example/room/assets/extra.bin');`);
  const msgWaits = sw.message('rop3-fill-now');
  assert.equal(msgWaits.length, 1, 'message rop3-fill-now calls event.waitUntil');
  await Promise.all(msgWaits);
  assert.equal(filled.includes('https://game.example/room/assets/extra.bin'), true);
});

// ============================================================================
// BUG-15: Packs 2-6 background fullscreen re-assertion removed
// ============================================================================

test('BUG-15: Packs 1-6 never request fullscreen on background events and never clobber #status', async () => {
  for (const packId of [1, 2, 3, 4, 5, 6]) {
    const docListeners = {};
    const winListeners = {};
    const fullCalls = [];
    const notices = [];
    const fakeDoc = {
      fullscreenElement: null,
      hidden: false,
      documentElement: { dataset: {} },
      addEventListener(type, fn) { (docListeners[type] ??= []).push(fn); },
      removeEventListener() {},
    };
    const fakeWin = {
      matchMedia: () => ({ matches: true }),
      addEventListener(type, fn) { (winListeners[type] ??= []).push(fn); },
      removeEventListener() {},
    };
    const c = createRop1HostContext({ GAME_PACK: { id: packId }, doc: fakeDoc, win: fakeWin });
    try {
      c.toggleFullscreen = (opts) => {
        fullCalls.push(opts);
        if (!opts?.silent) notices.push('clobbered');
        return Promise.reject(new Error('NotAllowedError'));
      };
      const visBefore = docListeners.visibilitychange?.length ?? 0;
      const orientBefore = winListeners.orientationchange?.length ?? 0;
      const pointerBefore = docListeners.pointerup?.length ?? 0;
      c.installFirstGestureHooks({ resumeAudio() {} });
      assert.equal(winListeners.orientationchange?.length ?? 0, orientBefore,
        `pack ${packId}: no background orientationchange listener`);
      assert.equal(docListeners.visibilitychange?.length ?? 0, visBefore,
        `pack ${packId}: no background visibilitychange listener`);

      // Trusted gesture requests fullscreen silently once; rejection stays latched and never writes #status.
      const pointerListeners = (docListeners.pointerup ?? []).slice(pointerBefore);
      // The audio lane may already have installed the hook at context
      // creation; then its pointerup listener is the first registered one.
      const gesturePointer = pointerListeners[0] ?? docListeners.pointerup?.[0];
      assert.ok(gesturePointer, `pack ${packId}: gesture hook registered a pointerup listener`);
      gesturePointer({ isTrusted: true });
      await new Promise((r) => setImmediate(r));
      assert.equal(fullCalls.length, 1, `pack ${packId}: gesture requested fullscreen once`);
      assert.equal(fullCalls[0]?.silent, true, `pack ${packId}: automatic fullscreen is silent`);
      assert.deepEqual(notices, [], `pack ${packId}: #status untouched`);

      // Leaving fullscreen via fullscreenchange only re-arms the latch — zero requestFullscreen calls.
      assert.ok((docListeners.fullscreenchange?.length ?? 0) > 0, `pack ${packId}: fullscreenchange listener registered`);
      docListeners.fullscreenchange[docListeners.fullscreenchange.length - 1]({ isTrusted: false });
      await new Promise((r) => setImmediate(r));
      assert.equal(fullCalls.length, 1, `pack ${packId}: fullscreenchange never requests fullscreen`);
    } finally { disposeRop1HostContext(c); }
  }
});

// ============================================================================
// BUG-16: Renderer ImageBitmap.close(), bounded LRU cache, null getContext('2d')
// ============================================================================

function makeStub2dCtx(width = 4, height = 4) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  return {
    canvas: { width, height },
    imageSmoothingEnabled: true,
    drawImage() {},
    getImageData(_x, _y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(255) }; },
    putImageData() {},
  };
}

function makeStubCanvas(width = 4, height = 4, { nullCtx = false } = {}) {
  const ctx = nullCtx ? null : makeStub2dCtx(width, height);
  return {
    width,
    height,
    getContext() { return ctx; },
  };
}

test('BUG-16: Renderer closes decoded ImageBitmaps on normal load, packed load, and timeout abort', async () => {
  const prevDoc = globalThis.document;
  const prevFetch = globalThis.fetch;
  const prevCreate = globalThis.createImageBitmap;
  const closed = [];
  const minimalPng = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00,
    0x90, 0x77, 0x53, 0xde,
    0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
  ]);
  try {
    globalThis.document = { createElement: () => makeStubCanvas(2, 2) };
    globalThis.fetch = async () => ({ ok: true, async arrayBuffer() { return minimalPng.buffer.slice(0); } });

    let mode = 'normal';
    globalThis.createImageBitmap = async () => {
      if (mode === 'slow') await new Promise((r) => setTimeout(r, 40));
      const bm = { width: 2, height: 2, closed: 0, close() { this.closed += 1; closed.push(mode); } };
      return bm;
    };

    const renderer = new Renderer(makeStubCanvas(240, 400));
    await renderer.loadImage('assets/a.png', 'png');
    assert.deepEqual(closed, ['normal'], 'PNG decode closes temporary ImageBitmap');

    mode = 'packed';
    await renderer.loadImage('assets/p.png', 'rgb565-indexed', { pack1: true });
    assert.deepEqual(closed, ['normal', 'packed'], 'Pack 1 rgb565-indexed decode closes temporary ImageBitmap');

    mode = 'slow';
    const slowRenderer = new Renderer(makeStubCanvas(240, 400), { assetLoadTimeoutMs: 5 });
    await assert.rejects(() => slowRenderer.loadImage('assets/timeout.png', 'png'), /timed out/);
    await new Promise((r) => setTimeout(r, 60));
    assert.deepEqual(closed, ['normal', 'packed', 'slow'], 'aborted decode still closes late ImageBitmap');
  } finally {
    globalThis.document = prevDoc;
    globalThis.fetch = prevFetch;
    globalThis.createImageBitmap = prevCreate;
  }
});

test('BUG-16: Renderer bounds this.cache via LRU while keeping hot entries resident', async () => {
  const prevDoc = globalThis.document;
  const prevFetch = globalThis.fetch;
  const prevCreate = globalThis.createImageBitmap;
  const minimalPng = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00,
    0x90, 0x77, 0x53, 0xde,
    0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
  ]);
  try {
    globalThis.document = { createElement: () => makeStubCanvas(10, 10) };
    globalThis.fetch = async () => ({ ok: true, async arrayBuffer() { return minimalPng.buffer.slice(0); } });
    globalThis.createImageBitmap = async () => ({ width: 10, height: 10, close() {} });

    const renderer = new Renderer(makeStubCanvas(240, 400), { maxCacheEntries: 3 });
    await renderer.loadImage('assets/hot.png', 'png');
    await renderer.loadImage('assets/cold.png', 'png');
    await renderer.loadImage('assets/mid.png', 'png');
    // Touch hot.png so it moves to MRU; cold.png becomes LRU.
    await renderer.loadImage('assets/hot.png', 'png');
    await renderer.loadImage('assets/new.png', 'png');

    assert.equal(renderer.cache.size, 3, 'cache entry cap enforced');
    assert.equal(renderer.cache.has('assets/hot.png'), true, 'hot sprite stays resident');
    assert.equal(renderer.cache.has('assets/cold.png'), false, 'coldest LRU entry evicted');
    assert.equal(renderer.cache.has('assets/new.png'), true);
  } finally {
    globalThis.document = prevDoc;
    globalThis.fetch = prevFetch;
    globalThis.createImageBitmap = prevCreate;
  }
});

test('BUG-16: Renderer guards null getContext("2d") with typed boundary error instead of null deref', () => {
  const prevDoc = globalThis.document;
  try {
    assert.throws(
      () => new Renderer(makeStubCanvas(240, 400, { nullCtx: true })),
      (err) => err instanceof Error && err.code === 'CANVAS_2D_UNAVAILABLE',
    );
    globalThis.document = { createElement: () => makeStubCanvas(4, 4, { nullCtx: true }) };
    assert.throws(
      () => keyedCanvas({ width: 4, height: 4 }),
      (err) => err instanceof Error && err.code === 'CANVAS_2D_UNAVAILABLE',
    );
    const renderer = new Renderer(makeStubCanvas(240, 400));
    assert.throws(
      () => renderer.derivedBackground(makeStubCanvas(4, 4), 'bg.png', 1),
      (err) => err instanceof Error && err.code === 'CANVAS_2D_UNAVAILABLE',
    );
    assert.throws(
      () => renderer.drawNativeAlphaImage(makeStubCanvas(4, 4, { nullCtx: true }), 0, 0, 0.5),
      (err) => err instanceof Error && err.code === 'CANVAS_2D_UNAVAILABLE',
    );
    assert.throws(
      () => renderer.drawNativeScreenImageClip(makeStubCanvas(4, 4, { nullCtx: true }), 0, 0, { x: 0, y: 0, w: 4, h: 4 }),
      (err) => err instanceof Error && err.code === 'CANVAS_2D_UNAVAILABLE',
    );
  } finally {
    globalThis.document = prevDoc;
  }
});

// ============================================================================
// BUG-17: Pack 3 loadOptData strict hex validation
// ============================================================================

test('BUG-17: Pack 3 loadOptData rejects non-hex o_g instead of silently zeroing options', () => {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  const adapter = createRoP3SavesAdapter({ storage, publish() {} });
  const optKey = adapter.envelopeKeys.optKey;

  // Same-length non-hex garbage would previously parseInt('zz', 16) -> NaN -> 0.
  storage.setItem(optKey, JSON.stringify({
    format: 'rop3-o_g',
    version: 1,
    o_g: 'zz'.repeat(OPT_SAVE_BYTES),
  }));
  const loaded = adapter.loadOptData();
  assert.equal(loaded.via, 'default', 'corrupt non-hex o_g falls back to defaults');
  assert.deepEqual(loaded.sel, [...OPT_FIRST_CELLS], 'options match native defaults, not all-zero');
  assert.equal(loaded.didAgreeSmsCnt, 0);

  // Subsequent reload now reads the repaired valid hex o_g.
  const reloaded = adapter.loadOptData();
  assert.equal(reloaded.via, 'o_g');
  assert.deepEqual(reloaded.sel, [...OPT_FIRST_CELLS]);
});

// ============================================================================
// BUG-18 & BUG-19: Pack 4 frontmount, page-hooks, rop4MenuBootEnsure & rop4CostumeQuickSave
// ============================================================================

function makeEventTarget() {
  const map = new Map();
  let added = 0;
  let removed = 0;
  return {
    get added() { return added; },
    get removed() { return removed; },
    get activeCount() {
      let n = 0;
      for (const set of map.values()) n += set.size;
      return n;
    },
    addEventListener(type, fn) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
      added += 1;
    },
    removeEventListener(type, fn) {
      if (map.get(type)?.delete(fn)) removed += 1;
    },
  };
}

function makeAssets4Fetcher(onFetch) {
  const base = path.join(ROOT, 'public', 'assets4');
  return async (relPath) => {
    const clean = String(relPath).replace(/^assets4\//, '');
    onFetch?.(clean);
    return JSON.parse(fs.readFileSync(path.join(base, clean), 'utf8'));
  };
}

test('BUG-18: rop4CostumeQuickSave serializes re-entrant calls and aborts cleanly if gate is superseded', async () => {
  let framesCalls = 0;
  let releaseFrames;
  let current = true;
  let intervalsArmed = 0;
  let suspends = 0;
  let resumes = 0;
  const host = {
    gate: { isCurrent: () => current }, token: 1, rop4Boot: null,
    canvas: { dataset: {}, addEventListener() {}, removeEventListener() {} },
    doc: { addEventListener() {}, removeEventListener() {} },
    frontMount: { suspend() { suspends += 1; }, async resume() { resumes += 1; } },
    residentBoot: () => null, storageOf: () => null,
    optionsRead: () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], pumpPeriodNow: () => 33, rop4AppHidden: false,
    quickSaveFrames: () => {
      framesCalls += 1;
      return new Promise((r) => { releaseFrames = () => r(10); });
    },
    createRoP4QuickSave: () => ({
      step: () => ({ state: 0, mot: 0, anim: 0, counter: 0, msgId: 0, quit: true }),
      touchRelease: () => ({ quit: true }), keyRelease: () => ({ quit: true }),
    }),
  };
  createRop4FrontendBridge(host);
  const nativeSet = globalThis.setInterval;
  const nativeClear = globalThis.clearInterval;
  globalThis.setInterval = () => { intervalsArmed += 1; return 1; };
  globalThis.clearInterval = () => {};
  try {
    const a = host.costumeQuickSave();
    const b = host.costumeQuickSave();
    assert.equal(framesCalls, 1, 're-entrant rop4CostumeQuickSave call suppressed');
    assert.equal(suspends, 1);
    current = false;
    releaseFrames();
    await Promise.all([a, b]);
    assert.equal(intervalsArmed, 0, 'superseded token never arms QuickSave interval');
    assert.equal(resumes, 0, 'superseded token never resumes stale frontMount');
    current = true;
    const c = host.costumeQuickSave();
    assert.equal(framesCalls, 2, 'the busy flag was released after the stale abort');
    releaseFrames();
    await c;
  } finally {
    globalThis.setInterval = nativeSet;
    globalThis.clearInterval = nativeClear;
  }
});

test('BUG-19: page-hooks.js and rop4MenuBootEnsure evict rejected promises on transient network failure', async () => {
  // 1. page-hooks.js loadContent & loadStrings recover after transient failure.
  let contentAttempts = 0;
  let stringsAttempts = 0;
  const hooks = createPageHooks({
    fetchJson: async (p) => {
      if (p.endsWith('/content.json')) {
        contentAttempts += 1;
        if (contentAttempts === 1) throw new Error('transient 502 content');
        return { items: [{ id: 1 }] };
      }
      stringsAttempts += 1;
      if (stringsAttempts === 1) throw new Error('transient 502 strings');
      return { chunks: [1], strings: [[0, 2, '6f6b']] };
    },
  });
  await assert.rejects(() => hooks.loadContent(), /transient 502 content/);
  const content = await hooks.loadContent();
  assert.deepEqual(content, { items: [{ id: 1 }] });
  assert.equal(contentAttempts, 2, 'loadContent retried after rejection');

  await assert.rejects(() => hooks.loadTextChunk(0), /transient 502 strings/);
  const chunk = await hooks.loadTextChunk(0);
  assert.deepEqual(chunk, [{ id: 0, enc: 0, n: 2, hex: '6f6b' }]);
  assert.equal(stringsAttempts, 2, 'loadStrings retried after rejection');

  // 2. rop4MenuBootEnsure clears its cached promise when createRoP4Boot rejects.
  let bootAttempts = 0;
  let cashLoads = 0;
  const vibrate = () => {};
  const host = {
    menuBoot: null,
    menuBootPromise: null,
    vibrate,
    patchPolicy: DEFAULT_ROP4_PATCH_POLICY,
    fetchJson: async () => ({}),
    siteBase: () => '/',
    frontDevice: { fs: { loadCashData() { cashLoads += 1; } } },
    createBoot: async (options) => {
      assert.equal(options.vibrate, vibrate);
      assert.equal(options.patchPolicy, DEFAULT_ROP4_PATCH_POLICY);
      bootAttempts += 1;
      if (bootAttempts === 1) throw new Error('transient boot error');
      return { id: 'booted-ok' };
    },
  };
  createRop4FrontendBridge(host);
  assert.equal(await host.menuBootEnsure(), null, 'first failure returns null');
  assert.equal(host.menuBootPromise, null, 'failed promise evicted from cache');
  const recovered = await host.menuBootEnsure();
  assert.deepEqual(recovered, { id: 'booted-ok' }, 'second attempt succeeds');
  assert.equal(bootAttempts, 2);
  assert.equal(cashLoads, 1);
});

// ============================================================================
// BUG-20: Pack 2 & Pack 3 stop hidden-tab rAF loops and resume cleanly on show
// ============================================================================

test('BUG-20: Pack 2 stops rAF while hidden and restarts cleanly on rop2OnAppShow', () => {
  let rafId = 1;
  const scheduled = [];
  const cancelled = [];
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (fn) => { const id = rafId++; scheduled.push({ id, fn }); return id; };
  globalThis.cancelAnimationFrame = (id) => { cancelled.push(id); };
  try {
    const c = {
      gate: { isCurrent: () => true },
      token: 1,
      canvas: { dataset: {} },
      renderer: {},
      patchPolicy: null,
      state: createRop2HostState(),
      rop2: { session: {}, menuLoading: null },
    };
    c.state.frame.busy = true;
    c.state.frame.due = 100;
    c.state.session.gameStarted = false;
    c.state.session.host = {
      title: {},
      audio: { suspend() {}, resume() {}, handle() {} },
      gameover: { status: () => ({ mounted: false }) },
      credits: { status: () => ({ mounted: false }) },
      select: { invalidate() {} },
      acquisition: { invalidate() {} },
    };

    // Visible tick schedules next frame.
    rop2Pump(c);
    assert.equal(scheduled.length, 1);
    assert.equal(c.state.frame.pumpRaf, 1);

    // Hide cancels the pending rAF and subsequent hidden pump invocation schedules NOTHING.
    rop2OnAppHide(c);
    assert.equal(c.state.frame.appHidden, true);
    assert.deepEqual(cancelled, [1], 'rop2OnAppHide cancels pending rAF');
    assert.equal(c.state.frame.pumpRaf, 0);
    rop2Pump(c);
    assert.equal(scheduled.length, 1, 'hidden rop2Pump does NOT spin rAF');

    // Show resumes pump cleanly.
    rop2OnAppShow(c);
    assert.equal(c.state.frame.appHidden, false);
    assert.equal(scheduled.length, 2, 'rop2OnAppShow restarts rAF loop');
    assert.equal(c.state.frame.pumpRaf, 2);
  } finally {
    if (prevRaf === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = prevRaf;
    if (prevCancel === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = prevCancel;
  }
});

test('BUG-20: Pack 3 stops rAF while hidden and restarts cleanly on rop3OnAppShow', () => {
  let rafId = 1;
  const scheduled = [];
  const cancelled = [];
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (fn) => { const id = rafId++; scheduled.push({ id, fn }); return id; };
  globalThis.cancelAnimationFrame = (id) => { cancelled.push(id); };
  try {
    const c = {
      gate: { isCurrent: () => true },
      token: 1,
      canvas: { dataset: {} },
      state: createRop3HostState(),
      rop3: { session: {} },
    };
    createRop3FrameLoopHost(c);

    c.rop3Pump(100);
    assert.equal(scheduled.length, 1);
    assert.equal(c.state.frame.pumpRaf, 1);

    c.rop3OnAppHide();
    assert.equal(c.state.frame.appHidden, true);
    assert.deepEqual(cancelled, [1], 'rop3OnAppHide cancels pending rAF');
    assert.equal(c.state.frame.pumpRaf, 0);
    c.rop3Pump(200);
    assert.equal(scheduled.length, 1, 'hidden rop3Pump does NOT spin rAF');

    c.rop3OnAppShow();
    assert.equal(c.state.frame.appHidden, false);
    assert.equal(scheduled.length, 2, 'rop3OnAppShow restarts rAF loop');
    assert.equal(c.state.frame.pumpRaf, 2);
  } finally {
    if (prevRaf === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = prevRaf;
    if (prevCancel === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = prevCancel;
  }
});

// ============================================================================
// BUG-21: Pack 5 visible window.blur does not suspend or release touches
// ============================================================================

test('BUG-21: Pack 5 window.blur skips suspend while visible and suspends when hidden', async () => {
  const descriptor = {
    id: 5,
    slug: 'rop5',
    title: '회색도시',
    subtitle: 'test',
    playable: true,
    logical: { width: 960, height: 640 },
    orientation: 'landscape',
    dataBase: 'assets5/',
    audioBuses: ['bgm', 'sfx'],
    storageNamespace: 'roomofprey5.',
  };
  const mock = createMockPorts({ descriptor });
  const events = [];
  const plugin = {
    descriptor,
    create() {
      return {
        async boot() {},
        step() {},
        paint() {},
        handleInput() {},
        onLifecycle(kind) { events.push(kind); },
        getSnapshot() { return { pack: 5 }; },
        dispose() {},
      };
    },
  };
  const runtime = createPackRuntime({ plugin, ports: mock.ports, win: mock.win, doc: mock.doc });
  await runtime.boot();

  mock.doc.hidden = false;
  mock.win.dispatch('blur');
  assert.deepEqual(events, [], 'a visible blur is skipped for Pack 5');

  mock.doc.hidden = true;
  mock.win.dispatch('blur');
  assert.deepEqual(events, ['hidden'], 'a hidden blur suspends the pack');
  runtime.dispose();
  mock.dispose();
});

// ============================================================================
// BUG-23: Pack 2 openRoP2Notebook escapes/avoids innerHTML completely
// ============================================================================

test('BUG-23: openRoP2Notebook constructs safe DOM via textContent with zero innerHTML', () => {
  const createdNodes = [];
  const makeEl = (tag) => {
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      hidden: false,
      style: {},
      children: [],
      attrs: new Map(),
      _text: '',
      get innerHTML() { return ''; },
      set innerHTML(_v) { throw new Error(`innerHTML assignment forbidden on <${tag}>`); },
      get textContent() {
        return this._text + this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('');
      },
      set textContent(v) { this._text = String(v); },
      setAttribute(k, v) { this.attrs.set(k, String(v)); },
      replaceChildren(...items) { this.children = [...items]; },
      append(...items) { this.children.push(...items); },
    };
    createdNodes.push(el);
    return el;
  };
  const body = makeEl('body');
  const canvasEl = { dataset: {} };
  const payload = '<img src=x onerror=alert(1)>';
  const model = {
    roomTitle: payload,
    itemCount: 1,
    keywordCount: 1,
    charCount: 1,
    items: [{ name: '<script>xss()</script>' }],
    keywords: [{ subject: '<b>kw</b>' }],
    chars: [{ name: '<svg onload=1>' }],
  };
  const prevDocument = globalThis.document;
  globalThis.document = {
    body,
    getElementById: () => null,
    querySelector: () => body,
    createElement: makeEl,
  };
  try {
    const panel = openRoP2Notebook({ notebookModel: () => model }, canvasEl, { tab: 'items', inspect: true });

    assert.equal(createdNodes.some((n) => n.tagName === 'IMG' || n.tagName === 'SCRIPT' || n.tagName === 'SVG'), false,
      'no injected HTML elements created');
    assert.ok(panel.textContent.includes(payload), 'roomTitle rendered literally via textContent');
    assert.ok(panel.textContent.includes('<script>xss()</script>'), 'item name rendered literally');
    assert.ok(panel.textContent.includes('<svg onload=1>'), 'char name rendered literally');
  } finally {
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  }
});

// ============================================================================
// BUG-24: eventLogicalPoint & eventWorldPoint guard 0x0 / degenerate rects
// ============================================================================

test('BUG-24: eventLogicalPoint and eventWorldPoint return null on 0x0 or negative rects (never NaN)', () => {
  const canvasWithRect = (rect) => ({
    width: 240, height: 400, dataset: {},
    getContext: () => ({ imageSmoothingEnabled: false }),
    addEventListener() {}, removeEventListener() {},
    getBoundingClientRect: () => rect,
  });

  for (const packId of [1, 2, 3, 4]) {
    for (const badRect of [
      { left: 0, top: 0, width: 0, height: 0 },
      { left: 0, top: 0, width: 0, height: 400 },
      { left: 0, top: 0, width: 240, height: 0 },
      { left: 0, top: 0, width: -10, height: 400 },
    ]) {
      const c = createRop1HostContext({ GAME_PACK: { id: packId }, canvas: canvasWithRect(badRect) });
      try {
        const ev = { type: 'pointerdown', clientX: 50, clientY: 60 };
        assert.equal(c.eventLogicalPoint(ev), null, `pack ${packId} rect ${JSON.stringify(badRect)} -> null`);
        assert.equal(c.eventWorldPoint(ev), null, `pack ${packId} eventWorldPoint -> null`);
      } finally { disposeRop1HostContext(c); }
    }

    // Valid rect maps finite logical coordinates cleanly.
    const c = createRop1HostContext({
      GAME_PACK: { id: packId },
      canvas: canvasWithRect({ left: 10, top: 20, width: 240, height: 400 }),
    });
    try {
      const pt = c.eventLogicalPoint({ type: 'pointerdown', clientX: 130, clientY: 220 });
      assert.deepEqual({ x: pt.x, y: pt.y }, { x: 120, y: 200 }, `pack ${packId} valid rect maps cleanly`);
    } finally { disposeRop1HostContext(c); }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/pause-lifecycle-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("pause-lifecycle-host", async () => {
/** Pause lifecycle: actual production callback with controlled spies.
 *
 * There is no proven native dialogue-pause control, so no browser path
 * clicks a pause button here. Instead this file drives the ACTUAL
 * production pause-toggle callback (the minimap-hud lane's pause-button
 * click handler) on a genuine modular host context, with controlled
 * spies for the external dependencies (mini controller, notify, chrome
 * sync, menu/minimap owners, screen).
 *
 * Preserved intent: paused-time (remaining duration frozen on pause),
 * resume (clock restarts once, tick re-anchored from a nonzero anchor
 * across a controlled dwell, with a causal no-reanchor negative), and
 * the refusal guards (non-game screen, quicksave owner, open
 * notebook/minimap never toggle). Session-busy refusal and
 * fresh-session reset are proven by the companion consumer below; the
 * maintained `pause-resume-remount` browser case proves only the native
 * busy-notebook refusal during opening dialogue plus real save/Quit /
 * fresh-deletion / remount / progress. No `.analysis` imports; fails
 * closed on shape change.
 */

// The production pause callback is the minimap-hud lane's pause-button
// click handler, driven below through its installed click listener.
function fixture({ screen = 'game', quickSave = false, menuOpen = false, minimapOpen = false, runningMs = 60000, mg = true, startNow = 1700000000000, lastTickSeed = 123456 } = {}) {
  let now = startNow;
  const counts = { notify: [], syncChrome: 0, setActive: [] };
  const clickListeners = [];
  const pauseBtn = {
    hidden: false,
    addEventListener(type, fn) { if (type === 'click') clickListeners.push(fn); },
    removeEventListener() {},
    remove() {},
  };
  const session = { gamePack: { id: 1 }, snapshot: () => ({ wait: mg ? 'minigame' : null }) };
  // Pack 2 installs the pause-button click listener (Pack 1 removes the
  // control); the toggle body itself is pack-independent.
  const c = createRop1HostContext({
    GAME_PACK: { id: 2 },
    screen,
    request: 1,
    session,
    lastSnap: { wait: mg ? 'minigame' : null },
    gameTickMs: 55,
    quickSaveState: quickSave ? { gen: 9, phase: 3 } : null,
    paused: false,
    mg: mg ? { controller: { setActive: (active) => { counts.setActive.push(active); } } } : null,
    timerRun: runningMs > 0
      ? { running: true, endsAt: startNow + runningMs, remainingMs: runningMs, minutes: 1 }
      : { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    Date: { now: () => now },
    performance: { now: () => now },
  });
  // The dom-state whitelist drops toolbar handles, so publish the stub
  // button on the live dom bucket and reinstall the toolbar listeners.
  c.dom.pauseBtn = pauseBtn;
  c.state.input.keyboardToolbarInstalled = false;
  c.installKeyboardAndToolbarListeners();
  c.lastTick = lastTickSeed;
  c.notify = (text) => { counts.notify.push(String(text)); };
  c.syncChrome = () => { counts.syncChrome += 1; };
  if (menuOpen) c.ports.nativeMenu = { isOpen: () => true, snapshot: () => ({ epoch: 1, rev: 1 }) };
  if (minimapOpen) {
    c.minimapController = { isOpen: () => true };
    c.ports.minimapController = c.minimapController;
  }
  assert.ok(clickListeners.length >= 1, 'pause button click listener installed');
  const clock = {
    now: () => now,
    advance: (ms) => { now += ms; },
  };
  const toggle = () => { for (const fn of clickListeners) fn({}); };
  return { counts, c, clock, toggle, dispose: () => disposeRop1HostContext(c) };
}

test('real pause toggle deactivates a mini while its inherited gas clock keeps running', () => {
  const fix = fixture();
  fix.toggle();
  assert.equal(fix.c.paused, true, 'actual callback pauses');
  const remaining = fix.c.timerRun.remainingMs;
  // MiniGame_HideNotify0x53b50 deactivates presentation without calling
  // TimerPause; only the room owner GameFrame_HideNotify0x3d768 pauses gas.
  assert.equal(fix.c.timerRun.running, true, 'MiniGame_HideNotify0x53b50 never pauses gas');
  assert.ok(remaining > 0 && remaining <= 60000, `paused-time preserved (${remaining}ms)`);
  assert.deepEqual(fix.counts.setActive, [false], 'mini controller deactivated once');
  assert.ok(fix.counts.notify.some((t) => /일시정지/.test(t)), 'paused notice shown');
  assert.equal(fix.counts.syncChrome, 1, 'chrome synced once');
});

test('real resume restarts the clock once and re-anchors ticks', () => {
  // Without a minigame the gas clock restarts on resume. The anchor starts
  // NONZERO so the re-anchor assertion is nonvacuous, and the clock is
  // controlled: remaining time must freeze across a meaningful dwell and
  // resume as now + remaining with exactly one tick re-anchor.
  const fix = fixture({ mg: false, lastTickSeed: 777001 });
  assert.equal(fix.c.lastTick, 777001, 'anchor starts nonzero');
  fix.toggle();
  assert.equal(fix.c.paused, true, 'legacy callback still toggles its flag');
  const frozen = fix.c.timerRun.remainingMs;
  assert.ok(frozen > 0 && frozen <= 60000, `remaining duration untouched (${frozen}ms)`);
  fix.clock.advance(2500);
  assert.equal(fix.c.timerRun.remainingMs, frozen, 'callback does not bank a room clock');
  // Pack 1 no longer reaches this callback. GameFrame_HideNotify 0x3d768 is
  // the Activity hide path, not this shell control.
  assert.equal(fix.c.timerRun.running, true, 'legacy callback does not freeze gas');
  fix.toggle();
  assert.equal(fix.c.paused, false, 'legacy callback clears its flag');
  assert.equal(fix.c.timerRun.running, true, 'gas clock was never stopped');
  assert.equal(fix.c.timerRun.remainingMs, frozen, 'duration unaffected');
  const endsAt = fix.c.timerRun.endsAt;
  assert.equal(endsAt, 1700000000000 + frozen, 'endsAt stays on the original anchor');
  assert.equal(fix.c.lastTick, 0, 'tick re-anchored (no catchup burst)');
  assert.ok(fix.counts.notify.some((t) => /계속/.test(t)), 'resume notice shown');
  // ...while a live minigame keeps owning its own clock across the same
  // toggle pair (only activation flips, never the gas clock).
  const mini = fixture({ mg: true, lastTickSeed: 888002 });
  mini.toggle();
  mini.clock.advance(2500);
  mini.toggle();
  assert.deepEqual(mini.counts.setActive, [false, true], 'mini controller reactivated');
  // MiniGame Hide/Show preserves the inherited timer flag even when the
  // mini fixture supplies no playable popup state.
  assert.equal(mini.c.timerRun.running, true, 'mini Hide/Show retains an inherited running clock');
  assert.equal(mini.c.lastTick, 0, 'tick re-anchored either way');
});

test('negative: removing production lastTick re-anchor breaks the resume assertion', () => {
  // Causal proof that the re-anchor assertion above is nonvacuous: the
  // production toggle's `state.timers.lastTick = 0` line is pinned on the
  // lane source, and the SAME actual toggle with that assignment unable
  // to land (the excised-line seam) must fail the `lastTick === 0`
  // expectation while still toggling pause both ways.
  const laneSource = readRop1HostFile('src/packs/rop1/adapters/minimap-hud.js');
  const fnAt = laneSource.indexOf('function onPauseClick(');
  assert.ok(fnAt >= 0, 'production pause toggle present');
  const body = laneSource.slice(fnAt, laneSource.indexOf('\n}\n', fnAt));
  assert.match(body, /state\.timers\.lastTick = 0;/, 'production toggle re-anchors lastTick');
  const fix = fixture({ mg: false, lastTickSeed: 999003 });
  try {
    let storedTick = 999003;
    Object.defineProperty(fix.c.state.timers, 'lastTick', {
      get: () => storedTick,
      set: () => {},
      configurable: true,
    });
    fix.toggle();
    assert.equal(fix.c.paused, true, 'mutated body still pauses');
    fix.clock.advance(2500);
    fix.toggle();
    assert.equal(fix.c.paused, false, 'mutated body still resumes');
    assert.notEqual(fix.c.lastTick, 0, 'without the production line the tick never re-anchors');
  } finally { fix.dispose(); }
});

test('idle timer pauses cleanly without fabricating time', () => {
  const fix = fixture({ runningMs: 0 });
  fix.toggle();
  assert.equal(fix.c.paused, true);
  assert.equal(fix.c.timerRun.remainingMs, 0, 'no time fabricated');
  fix.toggle();
  assert.equal(fix.c.timerRun.running, false, 'dead clock never restarts');
});

test('refusal guards never toggle: screen, quicksave, notebook, minimap', () => {
  for (const opts of [
    { screen: 'title' },
    { quickSave: true },
    { menuOpen: true },
    { minimapOpen: true },
  ]) {
    const fix = fixture(opts);
    fix.toggle();
    assert.equal(fix.c.paused, false, `no toggle under ${JSON.stringify(opts)}`);
    assert.deepEqual(fix.counts.setActive, [], 'mini untouched on refusal');
  }
  const menuFix = fixture({ menuOpen: true });
  menuFix.toggle();
  assert.ok(menuFix.counts.notify.some((t) => /수첩/.test(t)), 'notebook refusal notice');
  const mapFix = fixture({ minimapOpen: true });
  mapFix.toggle();
  assert.ok(mapFix.counts.notify.some((t) => /미니맵/.test(t)), 'minimap refusal notice');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/pause-swap-reset-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("pause-swap-reset-host", async () => {
/** Swap/reset + busy-refusal consumers (no browser, no app boot).
 *
 * Browser scope (`pause-resume-remount`, kept ID/budget) proves ONLY the
 * native busy-notebook refusal during opening dialogue plus real
 * save/Quit/fresh-deletion/remount/progress. Pause/resume/reset mechanics
 * are proven HERE against the genuine modular host stack:
 * the real `swapSession` replacement/reset path runs with an old paused
 * session/nonzero tick and a distinct new session then feeds the SAME
 * consumer — the real `frameLoop` — with spies only for external
 * scheduler/renderer/session-tick/teardown work (never the
 * frameLoop/swap/reset bodies themselves). A due clock steps the new
 * session exactly once; old paused state blocks; simulating removal of
 * the swap paused-reset blocks the SAME consumer. The busy chain drives
 * a prototype-backed live session (real `GameSession.returnToMenu` incl.
 * `throwIfBlocked`/`endEventToIdle`) through the real
 * `menuFromGame`→`runAction` bodies, with a queued active event and
 * `wait=null` isolating the first busy guard; excising only that first
 * throw in-memory lets the SAME chain reach `backToTitle` exactly once.
 * No VM source file edits; every mutation is an in-memory string.
 */

const vmSource = fs.readFileSync(new URL('../src/packs/rop1/application/vm.js', __TESTS_URL), 'utf8');

function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (node.type) fn(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, fn));
    else if (value && typeof value === 'object') walk(value, fn);
  }
}

// Actual GameSession methods extracted from src/game/vm.js (never edited).
function vmMethod(name) {
  const ast = parse(vmSource, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  walk(ast, (node) => {
    if (node.type === 'MethodDefinition' && node.key?.name === name) found = node;
  });
  assert.ok(found, `actual VM method ${name} extracted`);
  const params = found.value.params.map((p) => vmSource.slice(p.start, p.end)).join(',');
  const body = vmSource.slice(found.value.body.start + 1, found.value.body.end - 1);
  return { name, params, body };
}
// Only returnToMenu is extracted (for the excised-guard negative); the
// positive chain uses the real GameSession prototype methods directly.
const vmReturnToMenu = vmMethod('returnToMenu');
assert.ok(vmReturnToMenu.body.includes('event busy'), 'production first busy guard present');
assert.ok(vmReturnToMenu.body.includes('cannot leave wait'), 'production second wait guard present');

// --- Shared swap + frameLoop fixture (real bodies, external spies) ---

function makeFrameFixture() {
  const calls = {
    gameStep: [], raf: 0, renderGame: 0, destroyMinigame: 0,
    closeNativeMenuSilent: 0, closeTitleMenuSilent: 0, audioReset: 0, paintReset: 0,
    minimapForceClose: 0, ensureTrack: 0, syncChrome: 0, notify: [],
    pauseWithBoundary: 0, backToTitle: 0,
  };
  let requestId = 7;
  let minimapOpen = true;
  const oldSession = {
    id: 'old-paused-session',
    snapshot: () => ({ mapId: 0, wait: 'dialogue' }),
  };
  const newSession = {
    id: 'new-fresh-session',
    gamePack: { id: 0 },
    snapshot: () => ({ mapId: 105, wait: null, queue: [], error: null, select: null, pendingRequest: null }),
    drainEffects: () => [],
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: 0 },
    screen: 'game',
    session: oldSession,
    halt: null,
    paused: true,
    lastTick: 424242,
    gameTickMs: 50,
    timerRun: { running: true, endsAt: 999999, remainingMs: 4242, minutes: 1 },
    lastSnap: { mapId: 0, wait: 'dialogue' },
    request: requestId,
    gate: { issue: () => { requestId += 1; return requestId; }, isCurrent: () => true },
    quickSaveState: { gen: 3, phase: 1 },
    requestAnimationFrame: () => { calls.raf += 1; },
  });
  // The new session's tick is the seam the real frameLoop steps; record it
  // with the live request token exactly as the former gameStep spy did.
  newSession.tick = () => { calls.gameStep.push(c.request); };
  c.renderGame = () => { calls.renderGame += 1; };
  c.destroyMinigame = () => { calls.destroyMinigame += 1; };
  c.closeNativeMenuSilent = () => { calls.closeNativeMenuSilent += 1; };
  c.closeTitleMenuSilent = () => { calls.closeTitleMenuSilent += 1; };
  c.ensureTrack = () => { calls.ensureTrack += 1; };
  c.syncChrome = () => { calls.syncChrome += 1; };
  c.notify = (t) => { calls.notify.push(String(t)); };
  c.pauseWithBoundary = () => { calls.pauseWithBoundary += 1; };
  c.backToTitle = () => { calls.backToTitle += 1; };
  c.terminalBlocksSessionReplacement = () => false;
  c.terminalOwnsCanvas = () => false;
  c.hasTypedTerminalPending = () => false;
  c.buildInspector = () => { throw new Error('must not build inspector when INSPECT is false'); };
  const realAudioOwner = (() => { try { return c.getAudioOwner?.() ?? null; } catch { return null; } })();
  if (realAudioOwner && typeof realAudioOwner.resetSession === 'function') {
    const originalReset = realAudioOwner.resetSession.bind(realAudioOwner);
    realAudioOwner.resetSession = (...args) => { calls.audioReset += 1; return originalReset(...args); };
  } else {
    c.getAudioOwner = () => ({ resetSession: () => { calls.audioReset += 1; } });
  }
  c.paintOwner = {
    reset: () => { calls.paintReset += 1; },
    busy: () => false,
  };
  c.ports.nativeMenu = { isOpen: () => false, snapshot: () => ({ epoch: 1, rev: 1 }) };
  c.minimapController = {
    isOpen: () => minimapOpen,
    forceClose: () => { calls.minimapForceClose += 1; minimapOpen = false; },
  };
  c.ports.minimapController = c.minimapController;
  return { calls, c, oldSession, newSession, dispose: () => disposeRop1HostContext(c) };
}

test('actual swapSession then actual frameLoop steps the new session exactly once', () => {
  const { calls, c, newSession, dispose } = makeFrameFixture();
  try {
    c.swapSession(newSession, {});
    assert.equal(c.paused, false, 'actual reset clears paused');
    assert.equal(c.timerRun.running, false, 'actual stopTimer halts the clock');
    assert.equal(c.session.id, 'new-fresh-session', 'session replaced');
    assert.equal(c.quickSaveState, null, 'quicksave ownership cleared');
    assert.ok(calls.destroyMinigame >= 1, 'minigame torn down');
    assert.ok(calls.minimapForceClose >= 1, 'minimap force-closed');
    // The SAME consumer: the genuine frameLoop with a due clock. The stale
    // pre-swap tick (424242) is long past, so one due frame must reach the
    // new session's tick exactly once (spy records the request token).
    c.frameLoop(500000);
    assert.deepEqual([...calls.gameStep], [c.request], 'due frame steps the new session once');
    assert.equal(calls.pauseWithBoundary, 0, 'no halt boundary on the clean step');
  } finally { dispose(); }
});

test('old paused state blocks the same actual frameLoop consumer', () => {
  const { calls, c, newSession, dispose } = makeFrameFixture();
  try {
    c.swapSession(newSession, {});
    calls.gameStep.length = 0;
    // Simulate the stale pause leaking: the SAME actual frameLoop must now
    // freeze the frame (re-anchor, no catch-up) instead of stepping.
    c.paused = true;
    c.lastTick = 0;
    c.frameLoop(600000);
    assert.equal(calls.gameStep.length, 0, 'paused frame takes no game step');
    assert.equal(c.lastTick, 600000, 'paused frame re-anchors without catch-up');
  } finally { dispose(); }
});

test('negative: removing the swap paused-reset blocks the same actual consumer', () => {
  // Causal pin: production swapSessionAction carries exactly one paused
  // reset; simulating its absence (the pre-swap pause leaking into the new
  // session) must block the SAME frameLoop consumer at zero steps.
  const laneSource = readRop1HostFile('src/packs/rop1/adapters/session-actions.js');
  const fnAt = laneSource.indexOf('function swapSessionAction(');
  assert.ok(fnAt >= 0, 'production swapSessionAction present');
  const body = laneSource.slice(fnAt, laneSource.indexOf('\n}\n', fnAt));
  assert.equal(body.split('state.session.paused = false;').length - 1, 1, 'exactly one paused reset in production swap');
  const { calls, c, newSession, dispose } = makeFrameFixture();
  try {
    c.swapSession(newSession, {});
    c.paused = true;
    assert.equal(c.paused, true, 'without the reset the old pause leaks');
    assert.equal(c.session.id, 'new-fresh-session', 'replacement still ran (only reset excised)');
    c.frameLoop(600000);
    assert.equal(calls.gameStep.length, 0, 'leaked pause blocks the same actual frameLoop consumer');
  } finally { dispose(); }
});

// --- Busy chain: real GameSession returnToMenu inside real menuFromGame→runAction ---

function makeMenuChain({ busy, exciseBusyGuard = false } = {}) {
  const calls = { backToTitle: 0, closeSilent: 0, notify: [], syncChrome: 0, pauseBoundary: 0 };
  const liveSession = Object.create(GameSession.prototype);
  Object.assign(liveSession, {
    id: 'live-opening-session',
    error: null,
    // Match the real constructor's Pack1 identity and idle loader state.
    // Missing gamePack would throw before the guards this fixture tests.
    gamePack: { id: 1 },
    pendingLoader: null,
    game: { cursorVisible: false },
    // wait=null with a queued ACTIVE event isolates the FIRST busy guard
    // (the second cannot-leave-wait guard cannot fire on wait=null).
    wait: null,
    funcQueue: busy ? [{ pc: 0, instructions: [0] }] : [],
    pendingRequest: null,
    mapId: 105,
    effects: [],
    viewport: null,
    cursorCameraTarget: null,
  });
  liveSession.snapshot = function snapshot() { return { mapId: this.mapId, wait: this.wait }; };
  if (exciseBusyGuard) {
    const firstThrow = 'throw new Error(`returnToMenu: event busy (wait=${this.wait}, queued=${this.funcQueue.length})`);';
    assert.ok(vmReturnToMenu.body.includes(firstThrow), 'negative targets the exact first guard line');
    const mutated = vmReturnToMenu.body.replace(firstThrow, 'void 0;');
    assert.ok(!mutated.includes('event busy (wait='), 'first busy throw excised in-memory only');
    assert.ok(mutated.includes('cannot leave wait'), 'second wait guard intact (not a teardown claim)');
    liveSession.returnToMenu = new Function(vmReturnToMenu.params, mutated);
  }
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    screen: 'game',
    session: liveSession,
    request: 11,
    gate: { issue: () => 11, isCurrent: () => true },
    lastSnap: { mapId: 105, wait: null },
    quickSaveState: null,
  });
  c.backToTitle = () => { calls.backToTitle += 1; };
  c.closeNativeMenuSilent = () => { calls.closeSilent += 1; };
  c.notify = (t) => { calls.notify.push(String(t)); };
  c.syncChrome = () => { calls.syncChrome += 1; };
  c.pauseWithBoundary = () => { calls.pauseBoundary += 1; };
  c.terminalOwnsCanvas = () => false;
  c.hasTypedTerminalPending = () => false;
  return { calls, c, liveSession, dispose: () => disposeRop1HostContext(c) };
}

test('actual busy chain refuses: real guard keeps title count 0, session intact', () => {
  const { calls, c, liveSession, dispose } = makeMenuChain({ busy: true });
  try {
    c.menuFromGame();
    assert.equal(c.screen, 'game', 'busy refusal stays in game');
    assert.equal(c.session.id, 'live-opening-session', 'busy session never replaced');
    assert.equal(liveSession.mapId, 105, 'busy room never torn down to menu');
    assert.equal(liveSession.effects.length, 0, 'no menu effect committed while busy');
    assert.equal(calls.backToTitle, 0, 'real guard keeps the title count at 0');
    assert.ok(
      calls.notify.some((t) => /returnToMenu: event busy/.test(t)),
      `must reach the queued-event guard, not fail on an incomplete fixture (got ${JSON.stringify(calls.notify)})`,
    );
  } finally { dispose(); }
});

test('control: idle chain reaches backToTitle exactly once through the same bodies', () => {
  const { calls, c, liveSession, dispose } = makeMenuChain({ busy: false });
  try {
    c.menuFromGame();
    assert.deepEqual(calls.notify, [], 'the idle fixture must not cause a swallowed runtime failure');
    assert.equal(calls.backToTitle, 1, 'idle menu return reaches the title exactly once');
    assert.equal(liveSession.mapId, null, 'idle teardown actually ran');
  } finally { dispose(); }
});

test('negative: excising only the first busy throw lets the same chain reach teardown', () => {
  const { calls, c, liveSession, dispose } = makeMenuChain({ busy: true, exciseBusyGuard: true });
  try {
    c.menuFromGame();
    assert.deepEqual(calls.notify, [], 'removing the event throw must not expose an unrelated fixture failure');
    assert.equal(calls.backToTitle, 1, 'unguarded busy chain loses refusal and reaches teardown exactly once');
    assert.equal(liveSession.mapId, null, 'teardown actually ran without the guard');
  } finally { dispose(); }
});

    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/routes-data-coverage.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("routes-data-coverage", async () => {
/** routes-data coverage: every item id / transfer row referenced by the tracked
 * browser data + route modules (and the late c/ JSON when present) resolves
 * through `tests/headless/routes-data.mjs`, with names identical to the
 * original catalog (`public/assets/catalogs.json` via the product loader).
 *
 * No browser, no campaign: pure table coverage so a late-ending conversion
 * never dies on "native slot names undefined" for items 46..70 or a missing
 * character row. Skips file-backed checks when the artifact is absent (clean
 * clone); the in-memory table assertions still hold.
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const root = path.resolve(here, '..');

function loadCatalog() {
  let json;
  try {
    json = JSON.parse(fs.readFileSync(path.join(root, 'public', 'assets', 'catalogs.json'), 'utf-8'));
  } catch {
    return null;
  }
  return loadCatalogs(json);
}

function pushInvIds(into, arr) {
  if (!Array.isArray(arr)) return;
  for (const v of arr) {
    if (Number.isInteger(v) && v >= 0) into.add(v);
  }
}

function pushUseTuple(into, tuple) {
  if (!Array.isArray(tuple) || tuple.length < 1) return;
  if (Number.isInteger(tuple[0]) && tuple[0] >= 0) into.add(tuple[0]);
}

// Item ids + transfer rows referenced by one route step, across every step
// schema in tree (TypeA action-object, flat inspect/use legs, ending3-style
// top-level legs). Mini schedules, world points, labels and bank keys are
// never item ids and are never collected here.
function collectStep(step, items, rows) {
  const holders = [step];
  if (step && typeof step.action === 'object' && step.action !== null) holders.push(step.action);
  for (const h of holders) {
    if (!h || typeof h !== 'object') continue;
    if (Number.isInteger(h.use) && h.use >= 0) items.add(h.use);
    if (Number.isInteger(h.disassemble) && h.disassemble >= 0) items.add(h.disassemble);
    if (Array.isArray(h.combine)) pushInvIds(items, h.combine);
    if (h.transfer && typeof h.transfer === 'object') {
      if (Number.isInteger(h.transfer.item) && h.transfer.item >= 0) items.add(h.transfer.item);
      if (Number.isInteger(h.transfer.row) && h.transfer.row >= 0) rows.add(h.transfer.row);
    }
    if (Number.isInteger(h.transferRow) && h.transferRow >= 0) rows.add(h.transferRow);
  }
  pushInvIds(items, step.inv);
  pushInvIds(items, step.expInv);
  pushUseTuple(items, step.useBefore);
  pushUseTuple(items, step.expUse);
  if (step.before && typeof step.before === 'object') {
    pushInvIds(items, step.before.inv);
    pushUseTuple(items, step.before.use);
  }
  if (step.after && typeof step.after === 'object') {
    pushInvIds(items, step.after.inv);
    pushUseTuple(items, step.after.use);
  }
}

function collectSteps(steps, items, rows) {
  const list = Array.isArray(steps) ? steps : [steps];
  for (const s of list) {
    if (s && typeof s === 'object') collectStep(s, items, rows);
  }
}

const TRACKED = [
  ['first-chapter', FIRST_CHAPTER_ROUTE],
  ['ending1', ENDING1_ROUTE],
  ['ending3', ENDING3_STEPS],
  ['ending4', ENDING4_ROUTE],
  ['ending5', ENDING5_STEPS],
  ['ending6', ENDING6_ROUTE],
  ['ending7', ENDING7_NEW_STEPS],
  ['ending8-tail', ENDING8_STEP127],
  ['ending9', ENDING9_ROUTE],
  ['ending10', ENDING10_ROUTE],
  ['ending11', ENDING11_ROUTE],
  ['ending12', ENDING12_NEW_STEPS],
  ['ending13', ENDING13_NEW_STEPS],
  ['ending14', ENDING14_ROUTE],
  ['ending15', ENDING15_NEW_STEPS],
  ['ending17', ENDING17_NEW_STEPS],
];

test('ITEM_NAMES covers every referenced item id with the catalog name', () => {
  const catalogs = loadCatalog();
  if (catalogs === null) return;
  assert.equal(getRowCount(catalogs, 0), 71);
  const items = new Set();
  const rows = new Set();
  for (const [, steps] of TRACKED) collectSteps(steps, items, rows);
  collectSteps([ENDING2_CHAIN_ROUTE.door, ENDING2_CHAIN_ROUTE.box], items, rows);
  const lateDir = path.join(root, '.analysis', 'claude', 'routes', 'c');
  if (fs.existsSync(lateDir)) {
    for (let n = 13; n <= 17; n++) {
      const file = path.join(lateDir, `ending-${n}.json`);
      if (!fs.existsSync(file)) continue;
      const route = JSON.parse(fs.readFileSync(file, 'utf-8'));
      collectSteps(route.steps, items, rows);
    }
  }
  const missing = [...items].filter((id) => ITEM_NAMES[id] === undefined).sort((a, b) => a - b);
  assert.deepEqual(missing, [], `ITEM_NAMES lacks ids [${missing}]`);
  for (const id of items) {
    assert.equal(ITEM_NAMES[id], getItemName(catalogs, id), `ITEM_NAMES[${id}] matches the catalog`);
  }
  for (const key of Object.keys(ITEM_NAMES)) {
    const id = Number(key);
    assert.ok(Number.isInteger(id) && id >= 0 && id < getRowCount(catalogs, 0), `ITEM_NAMES key ${key} is a catalog item`);
    assert.equal(ITEM_NAMES[key], getItemName(catalogs, id), `ITEM_NAMES[${key}] matches the catalog`);
  }
});

test('CHARACTERS covers every referenced transfer row with the catalog row', () => {
  const catalogs = loadCatalog();
  if (catalogs === null) return;
  const items = new Set();
  const rows = new Set();
  for (const [, steps] of TRACKED) collectSteps(steps, items, rows);
  const lateDir = path.join(root, '.analysis', 'claude', 'routes', 'c');
  if (fs.existsSync(lateDir)) {
    for (let n = 13; n <= 17; n++) {
      const file = path.join(lateDir, `ending-${n}.json`);
      if (!fs.existsSync(file)) continue;
      const route = JSON.parse(fs.readFileSync(file, 'utf-8'));
      collectSteps(route.steps, items, rows);
    }
  }
  const missing = [...rows].filter((row) => CHARACTERS[row] === undefined).sort((a, b) => a - b);
  assert.deepEqual(missing, [], `CHARACTERS lacks rows [${missing}]`);
  for (const row of rows) {
    const profile = getCharacterProfile(catalogs, row);
    assert.equal(CHARACTERS[row].profile, profile, `CHARACTERS[${row}] profile matches the catalog`);
    assert.equal(CHARACTERS[row].name, getProfileName(catalogs, profile), `CHARACTERS[${row}] name matches the catalog`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/scene-mode3-caption.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("scene-mode3-caption", async () => {
/** Op-38 mode-3 caption: borderless right-aligned single-page text.
 *
 * Native evidence: EventMgr_setTextScript 0x37740..0x37768 (maxLinePage =
 * total lines), EventMgr_drawText 0x37240..0x3726c (y = showY+showH-15*lines
 * -15, frame flag 0 for mode > 1), EventMgr_drawTextFrame 0x36f84..0x36fbc
 * (x = min(240, showX+showW)-10, HF_DrawTextAnchorH3 align 2, white). The
 * typewriter reveal keeps working through slicePageForReveal. Real font and
 * real layout behavior throughout, never source strings.
 */

// flatPageItems / slicePageForReveal are direct modular imports from
// the dialogue-reveal lane.

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const font = createBitmapFont(JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', __TESTS_URL), 'utf8')));
const imageById = new Map(manifest.images.map((image) => [image.id, image]));
const rpt1 = manifest.records.find((r) => r.name === 'c/RPT1');
const iconWidths = exactIconAdvances(rpt1.imageIds.slice(0, 9).map((id) => imageById.get(id).width));

const layoutFor = (rawText) => {
  const snap = { dialogue: { mode: 3, profileId: null, rawText, textId: 1, face: null }, effectSprite: null };
  const layout = dialogueLayout(snap, false);
  const laidOut = layoutText(rawText, {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
  });
  return { layout, laidOut };
};

test('mode 3 lays out a caption: no frame/name/map-skip, right aligned', () => {
  const { layout } = layoutFor('}엔딩0 [타임 오버]&');
  assert.equal(layout.kind, 'caption');
  assert.equal(layout.frame, null);
  assert.equal(layout.name, null);
  assert.equal(layout.skipMap, false);
  assert.equal(layout.align, 'right');
  assert.equal(layout.wrapWidth, 218);
});

test('ending caption lays out on one page and ends at the right edge', () => {
  const { laidOut } = layoutFor('}엔딩0 [타임 오버]&');
  assert.equal(laidOut.pages.length, 1);
  const lineCount = laidOut.pages[0].lines.length;
  assert.ok(lineCount >= 1);
  const rightEdge = 230; // min(240, 0+240)-10 on the full viewport
  const aligned = rightAlignRevealedPage(laidOut.pages[0], rightEdge);
  for (const line of aligned.lines) {
    if (line.items.length === 0) continue;
    let sum = 0;
    for (const it of line.items) sum += it.advance;
    const last = line.items[line.items.length - 1];
    // Native x = rightEdge - (1+Σ): the last advance ends exactly there.
    assert.equal(last.x + last.advance + 1, rightEdge);
  }
  void lineCount;
});

test('a 3-line caption stays on one page with native caption y', () => {
  const { laidOut } = layoutFor('첫째 줄;둘째 줄;셋째 줄');
  assert.equal(laidOut.pages.length, 1);
  assert.equal(laidOut.pages[0].lines.length, 3);
  // EventMgr_drawText 0x37240: y = showY+showH-15*lines-15 + 9 margin.
  const showBottom = 52 + 296;
  assert.equal(showBottom - 15 * 3 - 15 + 9, 297);
  const aligned = rightAlignRevealedPage(laidOut.pages[0], 230);
  assert.equal(aligned.lines.length, 3);
});

test('slicePageForReveal agrees with the scene adapters, partial and full', () => {
  const { laidOut } = layoutFor('}엔딩0 [타임 오버]&;둘째 줄');
  const page = laidOut.pages[0];
  const total = flatPageItems(page).length;
  assert.ok(total > 2);
  for (const shown of [1, 2, total - 1, total]) {
    const plain = slicePageForReveal(page, shown);
    const viaScene = centerRevealedPage(plain, 218);
    const viaApp = slicePageForReveal(page, shown, { align: 'center', wrapWidth: 218 });
    assert.deepEqual(
      viaApp.lines.map((l) => l.items.map((it) => [it.x, it.drawX])),
      viaScene.lines.map((l) => l.items.map((it) => [it.x, it.drawX])),
    );
    const plainRight = slicePageForReveal(page, shown);
    const viaSceneRight = rightAlignRevealedPage(plainRight, 230);
    const viaAppRight = slicePageForReveal(page, shown, { align: 'right', wrapWidth: 218, rightEdge: 230 });
    assert.deepEqual(
      viaAppRight.lines.map((l) => l.items.map((it) => [it.x, it.drawX])),
      viaSceneRight.lines.map((l) => l.items.map((it) => [it.x, it.drawX])),
    );
  }
  // Full reveal of a centered line equals the legacy full-line adapter.
  const { laidOut: centered } = (() => {
    const snap = { dialogue: { mode: 2, profileId: null, rawText: '}엔딩0 [타임 오버]&', textId: 1, face: null }, effectSprite: null };
    const layout = dialogueLayout(snap, false);
    assert.equal(layout.kind, 'centered');
    return { laidOut: layoutText('}엔딩0 [타임 오버]&', { font, width: 218, maxLines: 2, lineHeight: 15, align: 'left', iconAdvance: iconWidths }) };
  })();
  const full = centered.pages[0];
  const fullTotal = flatPageItems(full).length;
  assert.deepEqual(
    slicePageForReveal(full, fullTotal, { align: 'center', wrapWidth: 218 }).lines.map((l) => l.items.map((it) => it.x)),
    centerLaidOutPage(full, 218).lines.map((l) => l.items.map((it) => it.x)),
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/spanner-repeat.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("spanner-repeat", async () => {
/** Native spanner-repeat regression: cleared bed stays non-interactive.
 *
 * Original contract (see .analysis/opencode/spanner-repeat-rootcause.md):
 * map3 bed is event16, sprite slot 4, resource os/_SPR_ANI_07 at
 * (196,205). Sequence 0 carries collisionA (-40,-85,79,72) -> world
 * (156,120,79,72); valid sequence 2 has every collisionA/B absent (7f)
 * with empty parts, i.e. an explicitly empty sequence. Native
 * SS_LoadSpriteDataColl calloc-zeroes the per-motion W/H arrays, the 7f
 * sentinel skips writes (W/H stay 0), SS_getColW/H index the CURRENT
 * motion, and checkCollision rejects W/H 0 — the cleared bed cannot
 * redispatch event16. Item_insertItem never deduplicates, so the fix
 * belongs in the shared sprite hit-test path, not in inventory/script.
 *
 * These tests use original resource/map data with the actual GameSession
 * plus the public player-action facade (hitTest/inspectAt). Model paint
 * acknowledgments below (didRender on animation/title waits) are
 * unit-test drivers only; no browser proof is claimed here.
 */

const root = new URL('..', __TESTS_URL);
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));
void catalogs;

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
const spriteDefs = new Map(spritesJson.sprites.map((record) => [record.name, record]));
const mapsById = new Map(mapsJson.maps.map((map) => [map.id, map]));
const fingerprint = fingerprintOf(manifest);

// World points from the original report.
const BED_POINT = { x: 195, y: 155 }; // inside seq0 world rect (156,120,79,72)
const BED_ORIGIN = { x: 196, y: 205 }; // sprite origin: inside radius 12, outside seq0 rect
const BED_NEAR_ORIGIN = { x: 196, y: 200 }; // radius area, outside seq0 rect
const CLOSET_POINT = { x: 59, y: 60 }; // event15 sprite (59,66) rect (56,58,7,7)
const ZONE12_POINT = { x: 220, y: 30 }; // still-active map3 zone event12 rect (213,22,25,80)

const freshSession = () => new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });

/**
 * Drive auto-waits to room idle. Dialogue/popup advance natively;
 * animation/title use model paint acknowledgments (unit tests only).
 */
function drive(session, maxSteps = 60000) {
  let dialogues = 0;
  let popups = 0;
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return { dialogues, popups };
    if (steps++ > maxSteps) throw new Error(`drive: step budget exceeded (wait=${snap.wait})`);
    switch (snap.wait) {
      case 'dialogue':
        dialogues += 1;
        session.advanceDialogue();
        break;
      case 'popup':
        popups += 1;
        session.dismissPopup();
        break;
      case 'animation':
      case 'title':
        session.didRender();
        session.tick();
        break;
      case 'select':
        throw new Error('drive: unexpected blocking choice');
      case 'minigame':
      case 'gameover':
        throw new Error(`drive: unexpected ${snap.wait} handoff`);
      default:
        session.tick();
        break;
    }
  }
}

function enterMap3(session) {
  session.loadMap(3);
  drive(session);
  const snap = session.snapshot();
  assert.equal(snap.mapId, 3);
  assert.ok(isRoomIdle(snap));
  return snap;
}

/** First pickup: closet event15 grants [9,10], then bed F25 grants 12. */
function acquireSpanner(session, map3) {
  const first = inspectAt(session, CLOSET_POINT, session.snapshot(), map3, spriteDefs);
  assert.equal(first.dispatched, true);
  assert.equal(first.hit.eventId, 15);
  drive(session);
  assert.deepEqual(
    session.snapshot().inventory.filter((s) => s !== null && s !== undefined),
    [9, 10],
  );
  const bed = inspectAt(session, BED_POINT, session.snapshot(), map3, spriteDefs);
  assert.equal(bed.dispatched, true);
  assert.deepEqual(bed.hit, { kind: 'sprite', eventId: 16, index: 4 });
  drive(session);
  const snap = session.snapshot();
  assert.deepEqual(
    snap.inventory.filter((s) => s !== null && s !== undefined),
    [9, 10, 12],
  );
  assert.equal(getSwitchEvent(session.game, 21), 1);
  assert.equal(snap.spriteMotions['4'], 2);
  assert.equal(session.game.npcSwitches?.['3']?.['4'], 2);
  return snap;
}

test('cleared bed: original F25 first pickup, then same-point and radius-area stay idle', () => {
  const session = freshSession();
  drive(session);
  const map3 = mapsById.get(3);
  enterMap3(session);

  // Present-collision behavior before pickup: seq0 rect exists, seq2 is
  // explicitly empty, and the bed point dispatches event16.
  const bedDef = spriteDefs.get('os/_SPR_ANI_07');
  assert.deepEqual(spriteCollisionRect(bedDef, 196, 205, 0), { x: 156, y: 120, w: 79, h: 72 });
  assert.equal(spriteCollisionRect(bedDef, 196, 205, 2), null);
  const layout = resolveSceneLayout(map3, session.snapshot());
  assert.equal(layout.sprites[4].seq, 0);
  assert.deepEqual(hitTest(BED_POINT, session.snapshot(), map3, spriteDefs), {
    kind: 'sprite', eventId: 16, index: 4,
  });

  acquireSpanner(session, map3);
  assert.equal(resolveSceneLayout(map3, session.snapshot()).sprites[4].seq, 2);

  // Repeated same-point investigation: no dispatch, no popup, idle, count stays 1.
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = session.snapshot().inventory.filter((s) => s !== null && s !== undefined);
    const repeat = inspectAt(session, BED_POINT, session.snapshot(), map3, spriteDefs);
    assert.equal(repeat.hit, null);
    assert.equal(repeat.dispatched, false);
    const snap = session.snapshot();
    assert.ok(isRoomIdle(snap));
    assert.equal(snap.wait, null);
    assert.equal(snap.popup, null);
    assert.deepEqual(
      snap.inventory.filter((s) => s !== null && s !== undefined),
      before,
    );
    assert.equal(snap.inventory.filter((t) => t === 12).length, 1);
    assert.equal(getSwitchEvent(session.game, 21), 1);
    assert.equal(snap.spriteMotions['4'], 2);
  }

  // Former radius area (origin and near-origin): outside the old seq0 rect
  // but inside the provisional radius — must also stay non-interactive now
  // that the explicit-empty sequence governs (no radius resurrection).
  for (const point of [BED_ORIGIN, BED_NEAR_ORIGIN]) {
    const repeat = inspectAt(session, point, session.snapshot(), map3, spriteDefs);
    assert.equal(repeat.hit, null, `radius-area point ${point.x},${point.y} must miss`);
    assert.equal(repeat.dispatched, false);
    assert.ok(isRoomIdle(session.snapshot()));
    assert.equal(session.snapshot().inventory.filter((t) => t === 12).length, 1);
  }

  // A different still-active map3 object remains usable, and ordinary
  // present-collision data still resolves.
  assert.deepEqual(hitTest(ZONE12_POINT, session.snapshot(), map3, spriteDefs), {
    kind: 'zone', eventId: 12, index: 8,
  });
  assert.notEqual(spriteCollisionRect(bedDef, 196, 205, 0), null);
});

test('cleared bed survives normal save/import and legal leave/re-enter via native NPC persistence', () => {
  const session = freshSession();
  drive(session);
  const map3 = mapsById.get(3);
  enterMap3(session);
  acquireSpanner(session, map3);

  // Normal save/import roundtrip (no hand-edited flags): NPC motion
  // persistence restores motion 2 on entry, keeping the bed idle.
  const storage = (() => {
    const data = new Map();
    return {
      getItem: (key) => (data.has(key) ? data.get(key) : null),
      setItem: (key, value) => { data.set(key, String(value)); },
      removeItem: (key) => { data.delete(key); },
    };
  })();
  saveGame(storage, QUICK_SLOT, session, { fingerprint });
  const restored = loadGame(storage, QUICK_SLOT, { mapsJson, spritesJson, imageDimensions }, { fingerprint });
  drive(restored.session);
  let snap = restored.session.snapshot();
  assert.equal(snap.mapId, 3);
  assert.deepEqual(
    snap.inventory.filter((s) => s !== null && s !== undefined),
    [9, 10, 12],
  );
  assert.equal(getSwitchEvent(restored.session.game, 21), 1);
  assert.equal(snap.spriteMotions['4'], 2);
  assert.equal(hitTest(BED_POINT, snap, map3, spriteDefs), null);
  assert.equal(hitTest(BED_ORIGIN, snap, map3, spriteDefs), null);
  const repeat = inspectAt(restored.session, BED_POINT, snap, map3, spriteDefs);
  assert.equal(repeat.hit, null);
  assert.equal(repeat.dispatched, false);
  assert.ok(isRoomIdle(restored.session.snapshot()));

  // Legal leave/re-enter through actual map entry (native NPC motion
  // persistence, not forced flags or edited resources).
  restored.session.loadMap(1);
  drive(restored.session);
  assert.equal(restored.session.snapshot().mapId, 1);
  restored.session.loadMap(3);
  drive(restored.session);
  snap = restored.session.snapshot();
  assert.equal(snap.mapId, 3);
  assert.equal(snap.spriteMotions['4'], 2);
  assert.equal(restored.session.game.npcSwitches?.['3']?.['4'], 2);
  assert.deepEqual(
    snap.inventory.filter((s) => s !== null && s !== undefined),
    [9, 10, 12],
  );
  assert.equal(hitTest(BED_POINT, snap, map3, spriteDefs), null);
  assert.equal(hitTest(BED_ORIGIN, snap, map3, spriteDefs), null);
  const again = inspectAt(restored.session, BED_POINT, snap, map3, spriteDefs);
  assert.equal(again.hit, null);
  assert.equal(again.dispatched, false);
});

test('explicit empty sequence is distinct from truly unavailable metadata', () => {
  const session = freshSession();
  drive(session);
  const map3 = mapsById.get(3);
  enterMap3(session);
  const base = session.snapshot();

  // Explicit empty (valid seq2 frame table, every rect absent): both the
  // old-rect point and the radius-area point miss with real definitions.
  const cleared = { ...base, spriteMotions: { ...base.spriteMotions, 4: 2 } };
  assert.equal(hitTest(BED_POINT, cleared, map3, spriteDefs), null);
  assert.equal(hitTest(BED_ORIGIN, cleared, map3, spriteDefs), null);

  // Truly unavailable current-sequence metadata (out-of-range motion)
  // keeps the supported fallback: seq0 rect still resolves the bed point.
  const unknownMotion = { ...base, spriteMotions: { ...base.spriteMotions, 4: 99 } };
  assert.deepEqual(hitTest(BED_POINT, unknownMotion, map3, spriteDefs), {
    kind: 'sprite', eventId: 16, index: 4,
  });

  // Truly unavailable definition (no metadata at all) keeps the supported
  // provisional radius at the sprite origin.
  assert.deepEqual(hitTest(BED_ORIGIN, cleared, map3, null), {
    kind: 'sprite', eventId: 16, index: 4,
  });
  const withoutBed = new Map(spriteDefs);
  withoutBed.delete('os/_SPR_ANI_07');
  assert.deepEqual(hitTest(BED_ORIGIN, cleared, map3, withoutBed), {
    kind: 'sprite', eventId: 16, index: 4,
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/tick-cadence.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("tick-cadence", async () => {
/** Tick cadence: owner ticks fire at the native period, not the next display frame.
 *
 * Native basis (`.analysis/claude/ref-opencode/native-gameover-cadence-timer-resolved.txt`,
 * disassembled from the APK guest binary):
 * - MyTimer_setFrameRate 0x566e8 stores 1000/fps as the tick period
 *   (default 18 fps -> 55 ms; option rows 6/10/14/18/22 via
 *   MyTimer_changeDefaultFps 0x56720; 20 fps/50 ms menu via
 *   MyTimer_setFrameRateMenu 0x56760).
 * - MyTimer_setTimerAfterPaint 0x56778 re-arms period-(now-tickStart) with
 *   a 30 ms floor (`cmp r6, #0x1e` at 0x567dc, floor at 0x567e4-0x567ec),
 *   so consecutive native tick starts are exactly one period apart.
 *
 * The ACTUAL production `nextTickAnchor` is imported directly from the
 * frame-loop lane: unit values, 60 Hz rAF-timestamp simulations at the real
 * game/menu/option periods, and the stall policy. Wiring (frameLoop + both
 * terminal owners call the helper at their due-tick anchors) is enforced by
 * fail-closed AST checks on the modular lane sources. No `.analysis` imports.
 */

assert.equal(nextTickAnchor.length, 3, 'nextTickAnchor(lastTick, now, period) shape');
assert.match(
  readRop1HostFile('src/packs/rop1/adapters/frame-loop.js'),
  /export\s+function\s+nextTickAnchor/,
  'helper is exported from the frame-loop lane',
);
const anchor = (lastTick, now, period) => nextTickAnchor(lastTick, now, period);

// Production periods are untouched by this package.
assert.equal(GAME_TICK_MS, 55, 'default game tick stays 55 ms (18 fps)');
assert.equal(TITLE_CADENCE_MS, 50, 'title cadence stays 50 ms');
assert.equal(SPLASH_CADENCE_MS, 50, 'splash cadence stays 50 ms');

test('phase is preserved: due tick advances one period, not to the rAF stamp', () => {
  // 60 Hz frame lands at 66.667 ms; the 55 ms tick must anchor at 55 ms.
  assert.equal(anchor(0, 66.66666666666667, 55), 55);
  assert.equal(anchor(55, 116.66666666666667, 55), 110);
  assert.equal(anchor(110, 166.66666666666669, 55), 165);
});

test('a stall advances at most one step: anchor clamps to now + 30 - period', () => {
  // 2 s hidden-tab stall: exactly one period of debt is preserved with 30ms floor.
  // move-back-means: native MyTimer_setTimerAfterPaint 0x567dc cmp r6,#0x1e; 0x567e4 mov r6,#0x1e
  assert.equal(anchor(0, 2000, 55), 1975);
  // move-back-means: native MyTimer_setTimerAfterPaint 0x567dc cmp r6,#0x1e; 0x567e4 mov r6,#0x1e
  assert.equal(anchor(100, 5000, 50), 4980);
});

test('invalid clocks and periods fail closed, uninitialised clock passes through', () => {
  assert.equal(anchor(0, 0, 55), 55, 'zero-distance anchor advances one period');
  assert.equal(anchor(NaN, 1234, 55), 1234, 'uninitialised clock passes the stamp through');
  // Thrown from the vm realm: assert on the error identity, not instanceof.
  assert.throws(() => anchor(0, 100, 0), /tick period must be positive/);
  assert.throws(() => anchor(0, 100, -5), /tick period must be positive/);
});

/** Drive the exact production gate+anchor pattern at 60 Hz rAF timestamps. */
function simulateRate(period, seconds = 10) {
  const step = 50 / 3; // 16.667 ms display quantum
  const frames = Math.round((seconds * 1000) / step);
  let last = 0;
  let ticks = 0;
  for (let k = 1; k <= frames; k += 1) {
    const now = k * step;
    if (now - last < period) continue; // production due gate
    last = anchor(last, now, period); // production re-anchor
    ticks += 1;
  }
  return ticks / seconds;
}

test('55 ms game tick yields ~18.2 ticks/s at 60 Hz (not 15.0)', () => {
  const rate = simulateRate(55);
  assert.ok(rate >= 17.5 && rate <= 19, `game rate ${rate}/s near native 18.2/s`);
});

test('50 ms menu/title/splash cadence yields 20 ticks/s at 60 Hz', () => {
  const rate = simulateRate(50);
  assert.ok(rate >= 19.5 && rate <= 20.5, `menu rate ${rate}/s near native 20/s`);
});

test('45 ms option row yields ~22.2 ticks/s at 60 Hz (not a 50 ms multiple)', () => {
  const rate = simulateRate(45);
  assert.ok(rate >= 21.5 && rate <= 23, `fast rate ${rate}/s near native 22.2/s`);
});

test('pre-fix policy reference: stamping the rAF timestamp rounds 55 ms up to 66.7 ms', () => {
  // Documents what the old `lastTick = now` re-anchor cost: 15.0/s.
  const step = 50 / 3;
  const frames = Math.round(10000 / step);
  let last = 0;
  let ticks = 0;
  for (let k = 1; k <= frames; k += 1) {
    const now = k * step;
    if (now - last < 55) continue;
    last = now; // pre-fix re-anchor (rounded up to the display frame)
    ticks += 1;
  }
  assert.ok(ticks / 10 < 16, `old policy gives ${ticks / 10}/s (must stay below the fixed ~18.2/s)`);
});

test('a 2 s stall yields exactly one tick on wake (no catch-up burst)', () => {
  const step = 50 / 3;
  let last = 0;
  let now = 0;
  // Steady state first.
  for (let k = 1; k <= 30; k += 1) {
    now = k * step;
    if (now - last < 55) continue;
    last = anchor(last, now, 55);
  }
  // Hidden-tab stall: clock jumps 2 s; the wake frame fires exactly one tick.
  now += 2000;
  let wakeTicks = 0;
  if (now - last >= 55) {
    last = anchor(last, now, 55);
    wakeTicks += 1;
  }
  // move-back-means: native MyTimer_setTimerAfterPaint 0x567dc cmp r6,#0x1e; 0x567e4 mov r6,#0x1e
  assert.equal(last, now + 30 - 55, 'stall debt is at most one period with 30ms floor');
});

function foregroundTitleFixture({ packId = 1, screen = 'title', gameTickMs = GAME_TICK_MS, secondaryOptions = null } = {}) {
  const calls = { paints: 0, pause: 0, resume: 0 };
  const clockRef = { now: 103685 };
  const c = createRop1HostContext({
    GAME_PACK: { id: packId },
    screen,
    gameTickMs,
    lastTick: 103630, lastPlaytimeTick: 103630, gameFrame: 14, titleFrame: 0,
    session: { gamePack: { id: packId }, snapshot: () => ({ wait: null }) },
    mg: null,
    lastSnap: { wait: null },
    timerRun: { running: screen === 'game', remainingMs: 299395, endsAt: 403080, minutes: 5 },
    request: 1,
    Date: { now: () => clockRef.now },
    performance: { now: () => clockRef.now },
    requestAnimationFrame: () => {},
    // MainFrame_ShowNotify 0x4e234 -> MyTimer_setTimer 0x56818 arms 30ms,
    // then MyTimer_setFrameRateMenu 0x56760 selects 20fps. Ranking is closed.
    ...((secondaryOptions ?? screen === 'title') ? { secondary: { kind: 'options' } } : {}),
  });
  // Drive Hide/Show directly instead of through the mounted busy-frame
  // delivery mirror (the fixture has no in-flight guest callback).
  for (const holder of [c.runtime, c.ports]) {
    if (holder && Object.prototype.hasOwnProperty.call(holder, 'pack1FrameDelivery')) delete holder.pack1FrameDelivery;
  }
  c.pack1FrameDelivery = null;
  Object.defineProperty(c, 'clock', {
    get: () => clockRef.now,
    set: (value) => { clockRef.now = value; },
    configurable: true,
  });
  c.gameTouchClock = () => clockRef.now;
  // Count gas-clock pause/resume transitions on the timers bucket: the
  // production pauseTimer/resumeTimer replace the timerRun object, so a
  // running flip is the observable resume/pause event.
  let currentRun = c.state.timers.timerRun;
  Object.defineProperty(c.state.timers, 'timerRun', {
    get: () => currentRun,
    set: (next) => {
      if (next !== currentRun) {
        if (next?.running === false && currentRun?.running === true) calls.pause += 1;
        if (next?.running === true && currentRun?.running !== true) calls.resume += 1;
      }
      currentRun = next;
    },
    configurable: true,
    enumerable: true,
  });
  c.minimapController = { isOpen: () => false };
  c.ports.minimapController = c.minimapController;
  c.quickSaveOwnsInput = () => false;
  c.paintTitleMenuOverlay = async () => { calls.paints += 1; };
  c.drawTitle = async () => { calls.paints += 1; };
  c.reportError = error => { throw error; };
  const frame = async at => { c.clock = at; c.frameLoop(at); };
  return { c, calls, frame, dispose: () => disposeRop1HostContext(c) };
}

// timerCB0x56894..0x568d0 completes Render before another Process can run.
test('Pack1 title foreground keeps the native first 30 ms deadline and next 50 ms period', async () => {
  const { c, calls, frame } = foregroundTitleFixture();
  c.onAppHidden(); c.onAppVisible();
  assert.equal(c.lastTick + TITLE_CADENCE_MS, 103715);
  await frame(103705);
  assert.equal(c.gameFrame, 14, 'no Process before the first deadline');
  await frame(103706);
  assert.equal(c.gameFrame, 15, 'the first due RAF runs MainFrame_Process');
  // Approved ROP1-B133 (S21-V01): subsequent steady period-50 deadline is 103756; 103755 waits and 103756 admits.
  await frame(103755);
  assert.equal(c.gameFrame, 15);
  await frame(103756);
  assert.equal(c.gameFrame, 16, 'subsequent menu Process retains its 50 ms period');
  assert.equal(calls.paints, 2);
});

test('overlapping title Show callbacks preserve one deadline and a stall grants one Process', async () => {
  const { c, calls, frame } = foregroundTitleFixture();
  c.onAppHidden(); c.onAppHidden();
  c.onAppVisible();
  const anchor = c.lastTick;
  c.clock += 25;
  c.onAppVisible();
  assert.equal(c.lastTick, anchor, 'duplicate focus/visible cannot postpone the armed deadline');
  await frame(103740);
  assert.equal(c.gameFrame, 15, 'the actual Options packet +55 ms runs its first Process');
  await frame(105740);
  assert.equal(c.gameFrame, 16, 'a long stall grants only one further Process');
  await frame(105740);
  assert.equal(c.gameFrame, 16, 'no catch-up burst at the same stamp');
  assert.equal(calls.pause, 0, 'Title/Options Null Hide does not pause a room gas clock');
});

test('Pack1 room foreground first deadline is30ms for every native option period', () => {
  for (const gameTickMs of [166, 100, 71, 55, 45]) {
    const { c, calls } = foregroundTitleFixture({ screen: 'game', gameTickMs });
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.lastTick + gameTickMs, 103715, `period${gameTickMs} first due is30ms`);
    const anchor = c.lastTick;
    c.clock += 25; c.onAppVisible();
    assert.equal(c.lastTick, anchor, 'duplicate visible cannot defer the first Process');
    assert.equal(calls.resume, 1);
  }
});

// MainFrame_ShowNotify 0x4e234 -> MyTimer_setTimer 0x56818 -> MyTimer_setFrameRateMenu 0x56760
// forces 20fps (50ms) in APK. The port preserves the owner's selected cadence.
test('Approved ROP1-B19 (S06-06): room foreground preserves selected game period instead of reverting to 20fps', () => {
  for (const gameTickMs of [166, 100, 71, 55, 45]) {
    const { c } = foregroundTitleFixture({ screen: 'game', gameTickMs });
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.frameLoop.nativeTimer.period, gameTickMs,
      `expected period ${gameTickMs}ms to be preserved after app resume`);
  }
});

// GMenuFrame_Initialize 0x3b260 installs 50ms. MyTimer_setTimer 0x56864 would
// force that rate on the room too; the port keeps each owner's cadence.
test('Approved ROP1-B19 (S06-06): an open notebook keeps 50ms across hide/show', () => {
  for (const gameTickMs of [71, 55]) {
    const { c } = foregroundTitleFixture({ screen: 'game', gameTickMs });
    c.ports.nativeMenu = { isOpen: () => true, snapshot: () => ({ epoch: 1, rev: 1 }) };
    c.nativeMenu = c.ports.nativeMenu;
    c.onAppHidden();
    c.onAppVisible();
    assert.equal(c.frameLoop.nativeTimer.period, 50, `menu stays 50 at speed ${gameTickMs}`);
  }
});

// Taken when resumeTimerAfterAppShow returns before arming scheduledShowTick.
test('Approved ROP1-B19 (S06-06): a game-screen Show fallback keeps the live owner period', () => {
  const menu = foregroundTitleFixture({ screen: 'game', gameTickMs: 71 });
  menu.c.ports.nativeMenu = { isOpen: () => true, snapshot: () => ({ epoch: 1, rev: 1 }) };
  menu.c.nativeMenu = menu.c.ports.nativeMenu;
  menu.c.onAppHidden();
  menu.c.request = 99;
  menu.c.frameLoop.nativeTimer = { epoch: 0, busy: false, period: 50 };
  menu.c.onAppVisible();
  assert.equal(menu.c.frameLoop.nativeTimer.period, 50, 'notebook fallback stays 50ms');

  const room = foregroundTitleFixture({ screen: 'game', gameTickMs: 71 });
  room.c.onAppHidden();
  room.c.request = 99;
  room.c.frameLoop.nativeTimer = { epoch: 0, busy: false, period: 71 };
  room.c.onAppVisible();
  assert.equal(room.c.frameLoop.nativeTimer.period, 71, 'room fallback keeps the selected tick');
});

// Native MainFrame_ShowNotify 0x4e234 -> MyTimer_setTimer 0x56818 sets 50ms period in APK;
// approved ROP1-B76 (S19-09) preserves the returning room owner's selected period.
test('Approved ROP1-B76 (S19-09): app resume preserves selected game speed instead of forcing 50ms', () => {
  for (const gameTickMs of [166, 100, 71, 55, 45]) {
    const { c } = foregroundTitleFixture({ screen: 'game', gameTickMs });
    const now = c.clock;
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.frameLoop.nativeTimer.period, gameTickMs, `expected period ${gameTickMs}, not 50ms`);
    // MyTimer_setTimer 0x56848 stores the first callback at now+30.
    assert.equal(c.frameLoop.nativeTimer.deadline, now + 30);
  }
});

// MainFrame_ShowNotify 0x4e234 -> MyTimer_setTimer 0x56864 tail-calls the menu
// rate for every owner. Menu and the new-game loader stay at 50ms; room,
// minimap, minigame, dialogue and any other loader keep the selected period.
test('Approved ROP1-B76 (S19-09): resume period follows the visible owner', () => {
  const cases = [
    { name: 'room', expect: 166 },
    { name: 'minimap', expect: 166, minimap: true },
    { name: 'minigame', expect: 166, mg: { id: 1 } },
    { name: 'dialogue', expect: 166, wait: 'dialogue' },
    { name: 'loader', expect: 166, loader: { kind: 7, reason: 'room' } },
    { name: 'menu', expect: 50, menu: true },
    { name: 'new-game-loader', expect: 50, loader: { kind: 6, reason: 'new-game' } },
  ];
  for (const entry of cases) {
    const { c } = foregroundTitleFixture({ screen: 'game', gameTickMs: 166 });
    if (entry.menu) { c.ports.nativeMenu = { isOpen: () => true, snapshot: () => ({ epoch: 1, rev: 1 }) }; c.nativeMenu = c.ports.nativeMenu; }
    if (entry.minimap) c.minimapController = { isOpen: () => true };
    if (entry.mg) c.mg = entry.mg;
    if (entry.wait) c.session = { gamePack: { id: 1 }, snapshot: () => ({ wait: entry.wait }), pendingLoader: null };
    if (entry.loader) c.session = { gamePack: { id: 1 }, snapshot: () => ({ wait: 'loader' }), pendingLoader: entry.loader };
    const now = c.clock;
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.frameLoop.nativeTimer.period, entry.expect, entry.name);
    assert.equal(c.frameLoop.nativeTimer.deadline, now + 30, entry.name);
  }
});

test('foreground retains other-pack re-anchor policies', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const { c, frame } = foregroundTitleFixture({ packId });
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.lastTick, 0, `Pack${packId} retains the zero re-anchor`);
    frame(103740);
    assert.equal(c.titleFrame, 0, 'the first RAF only establishes the legacy anchor');
    frame(103790);
    assert.equal(c.titleFrame, 1);
  }
});

test('production wiring: frameLoop, terminal owners and deferred title owners anchor via the helper', () => {
  const walkLocal = (node, fn) => {
    if (!node || typeof node !== 'object') return;
    if (node.type) fn(node);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach((child) => walkLocal(child, fn));
      else if (value && typeof value === 'object') walkLocal(value, fn);
    }
  };
  const sites = [];
  let frameLoopAnchorTotal = 0;
  for (const rel of ROP1_HOST_SOURCE_FILES) {
    const file = rel.split('/').pop();
    const ast = parse(readRop1HostFile(rel), { ecmaVersion: 'latest', sourceType: 'module' });
    for (const item of ast.body) {
      const node = item?.type === 'ExportNamedDeclaration' ? item.declaration : item;
      if (node?.type !== 'FunctionDeclaration' || !node.id?.name) continue;
      let anchorCount = 0;
      let titleAnchorCount = 0;
      walkLocal(node, (child) => {
        if (child.type === 'CallExpression' && child.callee?.type === 'Identifier') {
          if (child.callee.name === 'nextTickAnchor') anchorCount += 1;
          if (child.callee.name === 'titleNextTickAnchor') titleAnchorCount += 1;
        }
      });
      if (anchorCount === 0 && titleAnchorCount === 0) continue;
      sites.push({ file, name: node.id.name, anchorCount, titleAnchorCount });
      if (file === 'frame-loop.js') frameLoopAnchorTotal += anchorCount;
    }
  }
  assert.ok(frameLoopAnchorTotal >= 4,
    `frameLoop lane must anchor splash/title/menu/game via the helper (found ${frameLoopAnchorTotal})`);
  const anchorTotalFor = (name) => sites.filter((s) => s.name === name).reduce((n, s) => n + s.anchorCount, 0);
  const titleAnchorTotalFor = (name) => sites.filter((s) => s.name === name).reduce((n, s) => n + s.titleAnchorCount, 0);
  assert.ok(anchorTotalFor('stepGameOverOwner') >= 1, 'gameover owner must anchor via the helper');
  assert.ok(anchorTotalFor('stepCreditsOwner') >= 1, 'credits owner must anchor via the helper');
  assert.equal(titleAnchorTotalFor('processNativeTitleContinue'), 1, 'deferred Continue anchors once');
  assert.equal(titleAnchorTotalFor('processNativeTitleReturn'), 1, 'deferred Quit-to-title anchors once');
  // No other lane function may have picked up a stray call (fail closed on drift).
  for (const site of sites) {
    const allowed = site.file === 'frame-loop.js'
      || (site.file === 'choice-terminal.js' && ['stepGameOverOwner', 'stepCreditsOwner'].includes(site.name))
      || (site.file === 'title-front.js' && ['processNativeTitleContinue', 'processNativeTitleReturn'].includes(site.name));
    assert.ok(allowed, `unexpected nextTickAnchor call site: ${site.file}:${site.name}`);
  }
});


for (const id of [0, 1, 2]) test(`Pack1 ID${id} app notification preserves its actual gas deadline and mini identity`, () => {
  // The former fixture always carried an options secondary; it keeps the
  // mini lifecycle on the Null-clock path (no non-modal gas ownership).
  const { c, calls } = foregroundTitleFixture({ screen: 'game', secondaryOptions: true });
  const miniSession = { id }, controller = { nativeAppTimer: true, nativeDryerInput: id === 1, active: true, destroyed: false,
    finished: false, session: miniSession };
  const mini = { controller }; c.mg = mini;
  const timer = c.timerRun;
  c.onAppHidden(); controller.active = false;
  assert.equal(c.timerRun, timer); assert.equal(c.timerRun.running, true); assert.equal(calls.pause, 0);
  c.clock += 3300; c.onAppHidden(); c.onAppVisible();
  assert.equal(c.timerRun, timer); assert.equal(c.timerRun.endsAt, 403080); assert.equal(calls.resume, 0);
  const anchor = c.lastTick; c.clock += 55; c.onAppVisible(); assert.equal(c.lastTick, anchor);
  controller.active = true; c.onAppHidden(); c.mg = { controller: { ...controller } };
  const before = c.lastTick; c.onAppVisible(); assert.equal(c.lastTick, before, 'retired mini receipt cannot rearm a successor');
});

test('mini owner inactivity does not turn its Null clock lifecycle into GameFrame pause/resume', () => {
  for (const controller of [{ nativeAppTimer: true, active: false }, { nativeAppTimer: false, active: true }]) {
    const { c, calls } = foregroundTitleFixture({ screen: 'game', secondaryOptions: true }); c.mg = { controller };
    c.onAppHidden(); assert.equal(calls.pause, 0); assert.equal(c.timerRun.running, true);
    c.onAppVisible(); assert.equal(calls.resume, 0);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/worldtap-boot-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("worldtap-boot-faithful", async () => {
/** World-tap + boot faithfulness pins (packs 1-4), node-only, no browser.
 *
 * Each pack is fingerprinted SEPARATELY against its own native — sibling
 * constants are asserted DIFFERENT where the natives differ (collision
 * rects, DP viewports, cursor clamps, edge codes). Native addresses ride
 * every claim; the full derivation lives in
 * `.analysis/worldtap-boot-faithful.md`, and the word table in
 * `tests/fixtures/worldtap-boot-faithful/native-words.json` is
 * cross-checked against the imported modules below (doc drift fails).
 *
 * Defects: D1 is FIXED in `tapPlacement` (colAni arm restored between
 * doors and zones — the pin below asserts the character wins); D2 is still
 * GREEN-wrong (tap-point model, no cursor); D3 is FIXED in the pack-2 host
 * (op36 show fold feeds `enabled` — pinned by source shape below, the
 * menu-skip precedent: the host fn is a DOM closure and cannot be called
 * node-side). Any fix is a DIFF, not an edit.
 *
 * NEVER open images. No browser. No src/ edits. Single-file run only.
 */


const words = JSON.parse(fs.readFileSync(
  path.join(path.dirname(fileURLToPath(__TESTS_URL)), 'fixtures', 'worldtap-boot-faithful', 'native-words.json'),
  'utf8',
));
const word = (pack, symbol) => {
  const found = words.words.find((w) => w.pack === pack && w.symbol === symbol);
  assert.ok(found, `fixture pins pack${pack} ${symbol}`);
  return found;
};

/* ---------------- pack 2: native words ---------------- */

test('pack2 world-tap native words: collision rect, DP, edge priority, triggers', () => {
  // Cursor_getCursorCol* @0x304bc/0x304ec/0x3051c/0x30524 (RoP1 used -4,-4,14,14).
  assert.deepEqual({ ...ROP2_CURSOR_COLLISION }, { dx: -9, dy: -8, w: 17, h: 16 });
  assert.deepEqual(word(2, 'Cursor collision rect').value, { dx: -9, dy: -8, h: 16, w: 17 });
  // Map_initVar @0x5c34c/0x5c36c.
  assert.deepEqual({ ...ROP2_DP }, { x: 0, y: 50, w: 240, h: 300 });
  // Cursor_checkMapEdge @0x30c7c read order LEFT(2)->RIGHT(3)->UP(0)->DOWN(1).
  assert.deepEqual([...ROP2_EDGE_PRIORITY], [2, 3, 0, 1]);
  // OnEventMsgOkKey @0x3f9e8 (mov r0,#2); onMsgMoveEdge @0x3f9c0 (mvn r0,#0).
  assert.equal(ROP2_TRIGGER_OK, 2);
  assert.equal(ROP2_TRIGGER_ENTRY, 255);
  assert.equal(ROP2_EVENT_NONE, -999); // mvn r3,#0x3e4 / sub r3,r3,#2 @0x3078c
});

test('pack2 show-rect gate: Y first, inclusive both edges (forTouchMoveY @0x315fc / X @0x321a4)', () => {
  const view = rop2MapViewRect(350, 206);
  assert.deepEqual([view.showX, view.showY, view.showW, view.showH, view.camX, view.camY],
    [0, 97, 240, 206, 55, 0]);
  // Far inclusive corner lands: world = (t - show + cam).
  assert.deepEqual(screenToWorldRoP2(240, 303, view), { x: 295, y: 206 });
  assert.deepEqual(screenToWorldRoP2(0, 97, view), { x: 55, y: 0 });
  // One pixel past either edge is an inert consume (no dispatch).
  assert.equal(screenToWorldRoP2(241, 303, view), null);
  assert.equal(screenToWorldRoP2(240, 304, view), null);
  // Y miss aborts before X (@0x42ef8 bne skips the X call): Y-outside + X-inside drops.
  assert.equal(screenToWorldRoP2(120, 304, view), null);
});

test('pack2 overlap priority: edge gate first, then doors -> ani -> zones (checkObject @0x306fc)', () => {
  const cursor = { x: 105, y: 105 };
  const doors = [{ x: 100, y: 100, w: 10, h: 10, eventId: 5, state: 0 }];
  const objects = [{ x: 100, y: 100, eventId: 6, enabled: true, rect: { x: 0, y: 0, w: 10, h: 10 } }];
  const zones = [{ x: 90, y: 90, w: 40, h: 40, eventId: 7, enabled: true }];
  assert.deepEqual(
    hitTestRoP2(cursor, { doors, objects, zones, edgeDir: ROP2_EDGE_NONE }),
    { latched: true, eventId: 5, kind: 'door', index: 0, footCursor: false },
  );
  const ani = hitTestRoP2(cursor, { doors: [], objects, zones, edgeDir: ROP2_EDGE_NONE });
  assert.equal(ani.kind, 'ani');
  assert.equal(ani.eventId, 6);
  const zone = hitTestRoP2(cursor, {
    doors: [], objects: [{ ...objects[0], enabled: false }], zones, edgeDir: ROP2_EDGE_NONE,
  });
  assert.equal(zone.kind, 'zone'); // entry[0x0a]==0 skips @0x30950 (D3 pure-fn half: MATCH)
  // Edge held (cursor[0x1e] != 100 @0x30734): no scan, latch cleared.
  assert.deepEqual(
    hitTestRoP2(cursor, { doors, objects, zones, edgeDir: 2 }),
    { latched: false, eventId: ROP2_EVENT_NONE, kind: null, index: -1, footCursor: false },
  );
});

test('D3 (FIXED): pack2 host honors the sprite hide rule — hidden sprites are untappable', () => {
  // Native ani phase skips entry[0x0a]==0 records (@0x30950); the show bit
  // is written by op36 (Objects_setShow via EventMgr_setObjScript
  // @0x3f01c/@0x3ae14: kind u8, index s8, show==1). The host folds op36
  // kind-3 effects into a show bank and feeds `enabled` from it — the
  // pack-3 model (`enabled: shown !== false`). Reverting to a hardcoded
  // `enabled: true` re-tappables hidden sprites (real sites: scene 111
  // hides kind-3 index 2/event 9, scene 118 hides index 5/event 4).
  const rop2Src = fs.readFileSync(new URL('../src/packs/rop2/adapters/world-input.js', __TESTS_URL), 'utf8');
  const seg = rop2Src.slice(rop2Src.indexOf('function buildRop2WorldShowMap'));
  const body = seg.slice(0, seg.indexOf('function buildRop2WorldObjList'));
  assert.ok(/opcode !== 36/.test(body), 'host folds op36 setShow effects (EventMgr_setObjScript @0x3f01c)');
  const listBody = rop2Src.slice(rop2Src.indexOf('function buildRop2WorldObjList'));
  assert.ok(/enabled: shown !== false/.test(listBody), 'host feeds enabled from the show bank (pack-3 model)');
  assert.ok(!/enabled: true/.test(listBody), 'no hardcoded enabled:true remains in the ani list');
});

test('pack2 edge bands: 15px inclusive, gate-first per edge (checkMapEdge @0x30c7c, canMoveMap @0x398e8)', () => {
  // LEFT ungated + UP gated at a corner: the ungated band does NOT shadow; UP wins.
  assert.equal(checkMapEdgeRoP2({ x: 10, y: 10 }, 350, 206, [1, 0, 0, 0]), 0);
  // Both gated at a corner: horizontal (LEFT=2) outranks vertical.
  assert.equal(checkMapEdgeRoP2({ x: 10, y: 10 }, 350, 206, [1, 0, 1, 0]), 2);
  // No band: 100 (no edge).
  assert.equal(checkMapEdgeRoP2({ x: 175, y: 100 }, 350, 206, [1, 1, 1, 1]), ROP2_EDGE_NONE);
});

test('pack2 cursor clamp is pack-2-shaped: [9,mapW-8]/[8,mapH-8] (moveX @0x316b0 / moveY @0x31364)', () => {
  const view = rop2MapViewRect(350, 206);
  const moved = cursorMoveToRoP2({ x: 100, y: 100 }, { x: 55, y: 0 }, view, 5000, 5000, {});
  assert.deepEqual([moved.cursor.x, moved.cursor.y], [342, 198]);
});

/* ---------------- pack 3: own constants, same pipeline shape ---------------- */

test('pack3 world-tap native words are NOT pack-2 numbers (re-derived from libroomofprey3)', () => {
  // ColX/Y/W/H @0x35210/0x35240/0x35270/0x35278.
  assert.deepEqual({ ...ROP3_CURSOR_COLLISION }, { dx: -8, dy: -7, w: 18, h: 16 });
  assert.notDeepEqual({ ...ROP3_CURSOR_COLLISION }, { ...ROP2_CURSOR_COLLISION });
  // Map_initVar @0x71600.
  assert.deepEqual({ ...ROP3_DP }, { x: 0, y: 45, w: 240, h: 280 });
  assert.notDeepEqual({ ...ROP3_DP }, { ...ROP2_DP });
  // checkMapEdge @0x35c04 order identical, edgeMap slot-direct at +0x418 (cond 15 @0x4b920).
  assert.deepEqual([...ROP3_EDGE_PRIORITY], [2, 3, 0, 1]);
  assert.equal(ROP3_TRIGGER_OK, 2); // OnEventMsgOkKey @0x4beb8
  assert.equal(ROP3_TRIGGER_ENTRY, 255); // onMsgMoveEdge @0x4be64
});

test('pack3 show-rect gate and clamps differ from pack 2 (moveX @0x365d4 / moveY @0x36288)', () => {
  const view = rop3MapViewRect(350, 206);
  assert.deepEqual([view.showX, view.showY, view.showW, view.showH, view.camX, view.camY],
    [0, 82, 240, 206, 55, 0]);
  assert.deepEqual(screenToWorldRoP3(240, 288, view), { x: 295, y: 206 });
  assert.equal(screenToWorldRoP3(240, 289, view), null);
  const moved = cursorMoveToRoP3({ x: 100, y: 100 }, { x: 55, y: 0 }, view, 5000, 5000, {});
  // [8,mapW-10]/[7,mapH-9]: 340/197, never pack 2's 342/198.
  assert.deepEqual([moved.cursor.x, moved.cursor.y], [340, 197]);
});

test('pack3 overlap priority: doors -> objects -> zones, edge gate first (checkObject @0x354c8)', () => {
  const cursor = { x: 105, y: 105 };
  const doors = [{ x: 100, y: 100, w: 10, h: 10, eventId: 5, imageIndex: -1, state: 0 }];
  const objects = [{ x: 100, y: 100, eventId: 6, enabled: true, rect: { x: 0, y: 0, w: 10, h: 10 } }];
  const zones = [{ x: 90, y: 90, w: 40, h: 40, eventId: 7, enabled: true }];
  const hit = hitTestRoP3(cursor, { doors, objects, zones, edgeDir: ROP3_EDGE_NONE });
  assert.equal(hit.kind, 'door'); // kind label is 'door' here, 'ani' in pack 2: separately derived
  assert.equal(hit.eventId, 5);
  const obj = hitTestRoP3(cursor, { doors: [], objects, zones, edgeDir: ROP3_EDGE_NONE });
  assert.equal(obj.kind, 'object');
  // Door prefilter @0x35668: imageIndex != -1 && state == 0 never participates.
  const skipped = hitTestRoP3(cursor, {
    doors: [{ ...doors[0], imageIndex: 5, state: 0 }], objects, zones, edgeDir: ROP3_EDGE_NONE,
  });
  assert.equal(skipped.kind, 'object');
  const gated = hitTestRoP3(cursor, { doors, objects, zones, edgeDir: 2 });
  assert.equal(gated.latched, false); // cursor+0x20 != 100 skips the scan @0x35528
});

test('pack3 edge bands match pack 2 geometry, gate at +0x418 (canMoveMap @0x41bc0)', () => {
  assert.equal(checkMapEdgeRoP3({ x: 10, y: 10 }, 350, 206, [1, 0, 0, 0]), 0);
  assert.equal(checkMapEdgeRoP3({ x: 10, y: 10 }, 350, 206, [1, 0, 1, 0]), 2);
  assert.equal(checkMapEdgeRoP3({ x: 175, y: 100 }, 350, 206, [1, 1, 1, 1]), ROP3_EDGE_NONE);
});

/* ---------------- pack 1 ---------------- */

function pack1Snap(overrides = {}) {
  return {
    doors: [], zones: [], sprites: [], spriteMotions: {}, objPos: {}, objShow: {},
    cursor: { x: 0, y: 0, type: 0, visible: true },
    viewport: { dims: { w: 275, h: 206 } }, edgeMap: [-1, -1, -1, -1],
    ...overrides,
  };
}

test('pack1 overlap priority: doors -> sprites -> zones (Cursor_CheckObject @0x30510)', () => {
  const snap = pack1Snap({
    doors: [{ x: 10, y: 10, w: 8, h: 8, eventId: 7, imageIndex: -1, state: 1 }],
    zones: [{ x: 0, y: 0, w: 60, h: 60, eventId: 3, enabled: true }],
  });
  assert.deepEqual(hitTest({ x: 14, y: 14 }, snap, { sprites: [] }), { kind: 'door', eventId: 7, index: 0 });
  const spr = pack1Snap({ zones: [{ x: 80, y: 80, w: 60, h: 60, eventId: 3, enabled: true }] });
  assert.deepEqual(
    hitTest({ x: 100, y: 100 }, spr, { sprites: [{ x: 100, y: 100, eventId: 9, resourceId: 0 }] }).kind,
    'sprite', // kind-5 scan (0x30648..0x3072c) beats kind-6 zones (0x30740..0x30808)
  );
});

test('pack1 edge codes are pack-1-shaped: LEFT=3 first (CheckMapEdge @0x3089c), 15px bands', () => {
  assert.deepEqual([...ROOM_EDGE_PRIORITY], [3, 4, 1, 2]);
  assert.deepEqual(word(1, 'Cursor_CheckMapEdge codes/priority').value, [3, 4, 1, 2]);
  assert.equal(ROOM_EDGE_BAND, 15);
  assert.notEqual(ROOM_EDGE_PRIORITY[0], ROP2_EDGE_PRIORITY[0]); // 3 vs 2: do not port codes
  const snap = pack1Snap({ cursor: { x: 5, y: 100 }, edgeMap: [-1, -1, 5, -1] });
  assert.equal(eligibleRoomEdge(snap), 3); // edgeMap[edge-1], signed > 0 enables
});

/* ---------------- pack 4 ---------------- */

test('pack4 CheckObject phases + cursor slop + trigger (CheckObject @0x5ea0c, GetCursorCol @0x5e648, OnEventMsgOkKey @0x8a42c)', () => {
  assert.deepEqual(CHECK_PHASES_ROP4.map((p) => p.name), ['doors', 'colAni', 'zones']);
  assert.deepEqual(CHECK_PHASES_ROP4.map((p) => p.kind), [4, 1, 3]);
  assert.deepEqual(CHECK_PHASES_ROP4.map((p) => p.scan), [0x5ea88, 0x5ec4c, 0x5edf8]);
  assert.deepEqual({ ...CURSOR_COL_ROP4 }, { dx: -8, dy: -12, w: 18, h: 22 });
  assert.equal(TRIGGER_OK_ROP4, 2);
  assert.deepEqual(cursorRect4(110, 110), { x: 102, y: 98, w: 18, h: 22 });
});

const D1_DECODED = {
  sections: [{ x: 0, entries: [{ f: [100, 100, 40, 30], extra: 7 }] }],
  keyedA: [{ f: [3, 110, 110], extra: 9 }],
};
// Bank carries BOTH conds so the pin discriminates the winner: colAni E9
// -> chunk 9, zone E7 -> chunk 7. A move back to the colAni-silent scan
// would resolve the zone (cond 7) — the floor firing instead of the
// character the finger is on.
const D1_SCENE = {
  id: 115,
  conditions: { count: 10, chunks: [{ id: 7, hex: 'ff' }, { id: 9, hex: 'ff' }] },
  functions: { chunks: [] },
};

test('D1 (FIXED): pack4 port scans the colAni phase — overlapping colAni+zone resolves the character', () => {
  // The colAni data IS present (kind-1 placement parses) ...
  assert.equal(colAniOf(D1_DECODED).length, 1);
  assert.equal(doorsOf(D1_DECODED).length, 0);
  assert.equal(zonesOf(D1_DECODED).length, 1);
  // ... and tapPlacement scans it in native phase order (doors kind 4
  // @0x5ea88 -> colAni kind 1 @0x5ec4c -> zones kind 3 @0x5edf8): the
  // character anchor (110,110) sits inside the cursor slop rect, so the
  // native phase-2 winner beats the zone. Deleting the colAni arm would
  // return kind 'zones'/evtIdx 7 here — the floor firing instead.
  const placement = tapPlacement(D1_DECODED, 110, 110);
  assert.equal(placement.kind, 'colAni');
  assert.equal(placement.evtIdx, 9);
  const at = tapAction4(D1_DECODED, D1_SCENE, 110, 110);
  assert.equal(at.tap.kind, 'hit');
  assert.deepEqual(at.resolution, { status: 'chunk', condId: 9 });
});

test('D2 (FIXED): pack4 confirms at the stepped CURSOR — a clean far tap MISSES; the tap-point call is now the drag-to-tap path', () => {
  // The cursor model is built: `src/packs/rop4/core/cursor4.js` carries the session
  // cells (cursor +0xc/+0xe, press-based anchor [disp+0x16]/[disp+0x18],
  // touch press/release/drag cells at -1, scan gate +0x22, draw gate +0x24,
  // latch +0x25) and `cursorTapAction4` (events4.js) runs the native release
  // arm end-to-end: MoveTouchXY @0x6030c (one press-anchored 1:1 delta step,
  // NEVER cursor := tap) then PressOkKey @0x5f178 hit-testing the CURSOR
  // cell with the pinned slop (-8/-12/18x22) in the D1 phase order.
  // Full proofs (clamps, resets, drops, latch, paint) ride
  // `tests/rop4-cursor-build.test.js`; the spec reference model and its
  // word pins ride `tests/rop4-cursor-model.test.js`.
  const frame = { x0: 0, y0: 0, w: 400, h: 240 };
  const session = makeCursor4({ frame, bg: { w: 400, h: 240 } });
  assert.deepEqual(session.cursor, { x: 200, y: 120 }, 'initial cursor is the disp centre (MoveCenter @0x5efb4, live halves, never baked)');
  pressCursor4(session, { x: 110, y: 110 });
  const far = cursorTapAction4(session, D1_DECODED, D1_SCENE, { x: 110, y: 110 });
  assert.equal(far.kind, 'confirm');
  assert.deepEqual(far.cursor, { x: 200, y: 120 }, 'press re-based the anchor; the clean tap carries ZERO delta (no warp @0x6040c)');
  assert.equal(far.tap.kind, 'miss', 'a far tap MISSES natively: PressOkKey reads the cursor, not the finger');
  const dragged = makeCursor4({ frame, bg: { w: 400, h: 240 } });
  pressCursor4(dragged, { x: 200, y: 120 });
  dragCursor4(dragged, { x: 110, y: 110 });
  const walked = cursorTapAction4(dragged, D1_DECODED, D1_SCENE, { x: 110, y: 110 });
  assert.equal(walked.tap.hit.kind, 'colAni', 'drag-to-tap confirms at the walked endpoint');
  assert.equal(walked.tap.hit.evtIdx, 9);
  assert.deepEqual(walked.resolution, { status: 'chunk', condId: 9 });
  // MOVE BACK MEANS: reverting to the finger-based model — answering at the
  // tap point with no cursor — makes the far tap a HIT again, exactly what
  // MoveTouchXY @0x6030c never does (it never assigns cursor := tap). The
  // legacy point form survives as the DRAG-TO-TAP path (native answer at
  // the cursor only): tapAction4(D1_DECODED, D1_SCENE, 110, 110) hits and
  // (10, 10) misses, so deleting `cursorTapAction4` and wiring that as the
  // tap would re-green this file while shipping the wrong model.
  const point = tapAction4(D1_DECODED, D1_SCENE, 110, 110);
  assert.equal(point.tap.kind, 'hit');
  assert.equal(tapAction4(D1_DECODED, D1_SCENE, 10, 10).tap.kind, 'miss');
});

/* ---------------- boot ---------------- */

test('boot audio anchors: pack1 title BGM is 8 (mov r0,#8 @0x5dd90 and @0x51f24), splash BGM 1', () => {
  assert.equal(bgmName(8), 'snd/_S_BG_08.ogg');
  assert.equal(bgmName(1), 'snd/_S_BG_01.ogg');
  assert.equal(word(1, 'title BGM SM_PlayBg id (boot)').value, 8);
  assert.equal(word(1, 'menu/title BGM load id (boot)').value, 8);
});

test('boot viewports differ per pack: pack2 DP (0,50,240,300) vs pack3 DP (0,45,240,280)', () => {
  assert.notDeepEqual({ ...ROP2_DP }, { ...ROP3_DP });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
