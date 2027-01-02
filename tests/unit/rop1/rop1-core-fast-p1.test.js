// Consolidated unit suite (11 source files): tests/unit/rop1/rop1-core-fast-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { validateEndingEvidence } from '../../../scripts/qa-headless.mjs';
import { combineItems, disassembleItem, eligibleRoomEdge, hitTest, inspectAt, isRoomIdle, mapSpriteName, movePlayerCursor, pickUseSlot, resolveSceneLayout, ROOM_EDGE_BAND, ROOM_EDGE_PRIORITY, selectUseCharacter, spriteCollisionRect, transferItemTo, tryRoomEdge, useItemOn, useTransferredItemOn } from '../../../src/packs/rop1/application/player-actions.js';
import { getSwitchEvent, insertItem, setSwitchEvent } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { HFK_BANKS as ROP2_HFK_BANKS } from '../../../src/packs/rop2/presentation/render/font.js';
import * as P2 from '../../../src/packs/rop2/presentation/render/prim565.js';
import { layoutRoP2Text, rope2DialoguePage, rope2PageGlyphCount, sliceRoP2PageForReveal, splitRoP2Pages } from '../../../src/packs/rop2/presentation/render/text.js';
import { HFK_BANKS as ROP3_HFK_BANKS, ROP3_G4 } from '../../../src/packs/rop3/presentation/render/font.js';
import * as P3 from '../../../src/packs/rop3/presentation/render/prim565.js';
import { layoutRoP3Text, rop3PageGlyphCount, rope3DialoguePage, sliceRoP3PageForReveal } from '../../../src/packs/rop3/presentation/render/text.js';
import * as P4 from '../../../src/packs/rop4/presentation/render/prim565.js';
import { rop4WideBox } from '../../../src/packs/rop4/presentation/render/wide-anchor.js';
import { parseRoP5ScriptFile } from '../../../src/packs/rop5/core/script.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { createRop5AssetLoader } from '../../../src/packs/rop5/resources/assets.js';
import { parseRoP6ScriptFile } from '../../../src/packs/rop6/core/script.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { createRop6AssetLoader } from '../../../src/packs/rop6/resources/assets.js';
import { createFttAssetLoader } from '../../../src/platform/adapters/ftt-asset-loader.js';
import { ALPHA_DOMAINS, alphaFraction, assertAlpha255, assertAlphaPct, pctToAlpha255, signedPctToAlpha255 } from '../../../src/platform/primitives/alpha-domains.js';
import { ANCHOR_BOTTOM_CENTER, ANCHOR_CENTER, ANCHOR_TOP_LEFT, applyAnchor, scaledExtent, wideCenteredBox, wideFootprint } from '../../../src/platform/primitives/anchors.js';
import { csvGetByte, csvGetText, disassemblyOutputs, enabledKeywordIds, enabledProfileIds, indexCatalogContent, keywordsByCategory, mixCandidates, parseCsvGroupRows } from '../../../src/platform/primitives/catalog-csv.js';
import { alignCflX, alignCflY, CFL_ALIGN_HCENTRE, CFL_ALIGN_HRIGHT, CFL_ALIGN_VBOTTOM, CFL_BLEND_DEFAULT, CFL_BLEND_TEXTURED, cflBox, clampCflSrc, createClipController, describeCflBlit, describeCflTile, flipCflPivot, freshCflClipState, paintCflBlit, popCflClip, pushCflClip, scaleCflSize } from '../../../src/platform/primitives/cfl-draw.js';
import { parseCflScriptFile, resolveStrictUtf8Text, walkCflCommands } from '../../../src/platform/primitives/cfl-script.js';
import { createCp949EncoderFromCodes, decodeCp949, decodeCp949Lossy, encodeCp949, isCp949NulTerminated } from '../../../src/platform/primitives/cp949.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { ClassicRenderer } from '../../../src/platform/classic/classic-renderer.js';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../../../src/platform/classic/scene-plan.js';
import { DEFAULT_TICK_MS, makeFrameClock } from '../../../src/platform/primitives/frame-clock.js';
import { decodeFttEntry, decodeFttLzma, decodeImageRgba, extractFttChild, foldChecksum, FTT_CHECKSUM_BIT, FTT_CHECKSUM_XOR, FTT_CODEC_RAW, FTT_IMGFLAG_ALPHA_PLANE, FTT_IMGFLAG_TRANSPARENT, FTT_MAGENTA_565, FTT_MAGIC, FTT_NO_ATLAS, FTT_PXFMT_RGB565, FTT_PXFMT_RGBA, parseFttContainer, parseImageInfos, parseImageMappings, setPixelSource, splitSetPixels } from '../../../src/platform/primitives/ftt-container.js';
import { cp949PayloadGlyphBytes, decodeHnfHeader, HFK_CELL_BYTES, isHnfFontRenderable, isHnfGlyphPayload, normalizeHfkRows, parseHnfAuditTables } from '../../../src/platform/primitives/hnf-font.js';
import { applyObjectEffect, drawLine565, drawRect565, drawRoundLineRect565, EFFECT_WIDE_BLEND_NAMES, effectBlendTableValue, fillAlphaByte565, fillAlphaPct565, fillBlend565, fillOpaque565, fillRoundRect565, paintMaskShape, paintRoomBackground, paintWidePartOp, prodLcdMosaic565, resolveWidePartMirror } from '../../../src/platform/primitives/raster565.js';
import { blendTableValue565, changeHsb565, changeHsbPalette565, createArrayFb565, pack565, procPixelBlending565 } from '../../../src/platform/primitives/rgb565.js';
import { pageGlyphCount, selectDialoguePage, slicePageForReveal, splitLayoutPages } from '../../../src/platform/shell/dialogue-pager.js';
import { bankText, callSeam, clientPointer, jsonCap, makePublisher, SURFACE_ADAPTER_LIFECYCLE, validateSurfaceAdapter } from '../../../src/platform/shell/surface-contract.js';
import { creditsPlan, paintCreditsPlanGuarded } from '../../../src/packs/rop1/presentation/render/native-credits.js';
import { gameOverPlan, paintGameOverPlanGuarded } from '../../../src/packs/rop1/presentation/render/native-game-over.js';
import { buildStartupSplashPlan, composeStartupSplashFrame, paintStartupSplashFrame, splashChildTopLeft, validateStartupSplashDecoded, validateStartupSplashItems } from '../../../src/packs/rop1/presentation/render/native-startup-splash.js';
import { groupChildren, loadManifest, stripPngTrns } from '../../../src/resources/assets.js';
import { getCharacterProfile, getProfileName, loadCatalogs } from '../../../src/resources/catalogs.js';
import { loadLinkedText } from '../../../src/resources/linked-text.js';
import { loadMaps, resolveMapAssets } from '../../../src/resources/maps.js';
import { directionParts, loadSprites, safeDirectionParts } from '../../../src/resources/sprites.js';
import { fingerprintOf, loadGame, saveGame, slotKey } from '../../../src/packs/rop1/application/saves.js';
import { shouldShowEvidencePanels } from '../../../src/packs/rop1/presentation/ui/evidence-panels.js';
import { createNativeCredits } from '../../../src/packs/rop1/presentation/ui/native-credits.js';
import { createNativeGameOver } from '../../../src/packs/rop1/presentation/ui/native-game-over.js';
import { createNativeNetworkMenu } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { createStartupSplash, shouldFinishSplash, shouldRemainSplash, SPLASH_ANCHOR, SPLASH_CADENCE_MS, SPLASH_CHILD_EA, SPLASH_CHILD_MOBILE, SPLASH_COUNTER_LIMIT, SPLASH_EA_SHA, SPLASH_GROUP, SPLASH_MOBILE_SHA, splashKeyDecision, splashRawKeyRoute, splashReceiptCurrent, splashTickDue } from '../../../src/packs/rop1/presentation/ui/native-startup-splash.js';
import { stageAndCommitTerminalPlan } from '../../../src/packs/rop1/presentation/ui/native-terminal-compositor.js';
import { createTerminalReceipt, gameOverAssetGroups, isCurrentTerminalReceipt, isNetworkReturnMain, isTerminalWait, shouldInterceptGameAction, terminalPendingKey } from '../../../src/packs/rop1/presentation/ui/native-terminal-controller.js';
import { FIRST_CHAPTER_ROUTE } from '../../headless/first-chapter-data.mjs';
import { awaitEnding0RetryDestination, ENDING0_RETIRED_OFFER_BUTTON, ENDING0_RETRY_MAP, ending0DestinationReadback, isEnding0NativeTerminalReady, isEnding0ProfileTransition, isEnding0RetryDestination, isEnding0TerminalReceiptCurrent, isTimeoutTerminalSnap, readEnding0DestinationInspector, readEnding0NativeTerminalUi } from '../../headless/fresh-ending0-route.mjs';
import { ENDING12_CLICK_MARGIN, ending12NativeOf, isEnding12Clickable, isEnding12Interior, isEnding12ViewportStalled } from '../../headless/fresh-ending12-route.mjs';
import { isEnding14Clickable, isEnding14Interior, isEnding14ViewportStalled } from '../../headless/fresh-ending14-route.mjs';
import { isEnding15Clickable, isEnding15Interior, isEnding15ViewportStalled } from '../../headless/fresh-ending15-route.mjs';
import { isEnding16Clickable, isEnding16Interior, isEnding16ViewportStalled } from '../../headless/fresh-ending16-route.mjs';
import { isEnding17Clickable, isEnding17Interior, isEnding17ViewportStalled } from '../../headless/fresh-ending17-route.mjs';
import { CHAIN_TIMEOUT_MS } from '../../headless/fresh-ending2-route.mjs';
import { ENDING6_CLICK_MARGIN, ending6NativeOf, isEnding6Clickable, isEnding6Interior, isEnding6ViewportStalled } from '../../headless/fresh-ending6-route.mjs';
import { isTerminalGameoverKindReady, isTerminalGameoverReady, noteEnding2Sighting, noteEndingSighting, noteTerminalSighting } from '../../headless/routes.mjs';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import path, { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readRop1HostFile } from '../../helpers/rop1-host-test-harness.js';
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

// --- tests/camera-interior-accept.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("camera-interior-accept", async () => {
/** Camera-interior vs clickable-canvas acceptance (no browser).
 *
 * Covers the pure predicates behind `ensureInteriorViewport` in
 * `tests/headless/fresh-ending6-route.mjs` and
 * `tests/headless/fresh-ending12-route.mjs`:
 * - a central point is interior (preferred path, clean central click);
 * - a max-scroll edge point (map 7 at full scroll: world (337.4,147.6) ->
 *   native (227.4,244.6)) is NOT interior but IS clickable, so the stall
 *   path must accept it instead of looping to "never reached the canvas
 *   interior";
 * - a truly off-canvas point (native x=250) is neither interior nor
 *   clickable, so the stall path must throw.
 */

test('interior margin unchanged at 15 for both endings', () => {
  assert.equal(ENDING6_CLICK_MARGIN, 15);
  assert.equal(ENDING12_CLICK_MARGIN, 15);
});

test('central point is interior and clickable (both endings)', () => {
  for (const isInterior of [isEnding6Interior, isEnding12Interior]) {
    assert.equal(isInterior({ x: 120, y: 200 }), true);
  }
  for (const isClickable of [isEnding6Clickable, isEnding12Clickable]) {
    assert.equal(isClickable({ x: 120, y: 200 }), true);
  }
});

test('max-scroll edge point is not interior but is clickable (both endings)', () => {
  // Map 7 is 350 wide, maxscroll.x=110: world (337.4,147.6) maps to native
  // (227.4,244.6) at full scroll — past the 226 interior edge yet inside
  // the clickable [0,240]x[52,348] canvas bound.
  const snap = { camera: { x: 110, y: 0 }, viewport: { origin: { x: 0, y: 97 } } };
  const world = { x: 337.4, y: 147.6 };
  const native6 = ending6NativeOf(snap, world);
  const native12 = ending12NativeOf(snap, world);
  for (const native of [native6, native12]) {
    assert.ok(Math.abs(native.x - 227.4) < 1e-9, `native x near 227.4 (got ${native.x})`);
    assert.ok(Math.abs(native.y - 244.6) < 1e-9, `native y near 244.6 (got ${native.y})`);
  }
  assert.equal(isEnding6Interior(native6), false);
  assert.equal(isEnding12Interior(native12), false);
  assert.equal(isEnding6Clickable(native6), true);
  assert.equal(isEnding12Clickable(native12), true);
});

test('truly off-canvas point is neither interior nor clickable (both endings)', () => {
  const off = { x: 250, y: 244.6 };
  assert.equal(isEnding6Interior(off), false);
  assert.equal(isEnding12Interior(off), false);
  assert.equal(isEnding6Clickable(off), false);
  assert.equal(isEnding12Clickable(off), false);
});

test('predicates reject non-points (both endings)', () => {
  for (const fn of [isEnding6Interior, isEnding12Interior, isEnding6Clickable, isEnding12Clickable]) {
    assert.equal(fn(null), false);
    assert.equal(fn({ x: NaN, y: 200 }), false);
  }
});

test('viewport stall needs BOTH camera and cursor pinned (all six endings)', () => {
  const triples = [
    [isEnding6ViewportStalled, isEnding6Clickable],
    [isEnding12ViewportStalled, isEnding12Clickable],
    [isEnding14ViewportStalled, isEnding14Clickable],
    [isEnding15ViewportStalled, isEnding15Clickable],
    [isEnding16ViewportStalled, isEnding16Clickable],
    [isEnding17ViewportStalled, isEnding17Clickable],
  ];
  for (const [isStalled, isClickable] of triples) {
    // First iteration (no previous snapshot) is never a stall.
    assert.equal(isStalled(null, { x: 55, y: 0 }, null, { x: 10, y: 20 }), false);
    // False stall: camera unchanged but cursor still moving => keep going.
    assert.equal(
      isStalled({ x: 55, y: 0 }, { x: 55, y: 0 }, { x: 10, y: 20 }, { x: 15, y: 20 }),
      false,
      'camera-unchanged-but-cursor-moved is NOT a stall',
    );
    // Camera still panning (cursor pinned or not) => keep going.
    assert.equal(isStalled({ x: 55, y: 0 }, { x: 50, y: 0 }, { x: 10, y: 20 }, { x: 10, y: 20 }), false);
    assert.equal(isStalled({ x: 55, y: 0 }, { x: 50, y: 0 }, { x: 10, y: 20 }, { x: 15, y: 20 }), false);
    // True stall: both camera and cursor unchanged => stall.
    assert.equal(
      isStalled({ x: 55, y: 0 }, { x: 55, y: 0 }, { x: 10, y: 20 }, { x: 10, y: 20 }),
      true,
      'camera-and-cursor-both-unchanged is a stall',
    );
    // Stall outcome: accept when clickable, throw when outside the canvas.
    assert.equal(isClickable({ x: 120, y: 200 }), true, 'stalled interior point is clickable: accept');
    assert.equal(isClickable({ x: 250, y: 200 }), false, 'stalled off-canvas point is not clickable: throw');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/corpus.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("corpus", async () => {
const root = new URL('../', __TESTS_URL);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf-8'));
const manifestJson = readJson('public/assets/manifest.json');
const spriteJson = readJson('public/assets/sprites.json');
const mapJson = readJson('public/assets/maps.json');

test('p/RMI keeps 71 children with duplicates in manifest order', () => {
  const manifest = loadManifest(manifestJson);
  const children = groupChildren(manifest, 'p/RMI');
  const record = manifest.recordByName.get('p/RMI');
  assert.equal(children.length, 71);
  assert.deepEqual(children.map((c) => c.id), record.imageIds);
  assert.equal(children[4].id, 'da62dece096f4088638bb31a0b6b918100b1cf89c8ecf6db130af1b2b2efbc3e');
  assert.equal(children[35].id, children[4].id);
});

test('title sprite corpus matches native frame evidence', () => {
  const sprites = loadSprites(spriteJson);
  const rct = sprites.get('s/RCT');
  assert.deepEqual(rct.parsed.sequences.map((s) => s.frameCount), [41, 41, 41]);
  assert.deepEqual(directionParts(rct, 0, 0, 1), [
    { index: 0, flags: 0, image: 1, x: -80, y: -110, hex: '0001b092' },
  ]);
  const rmt = groupChildren(loadManifest(manifestJson), 's/RMT');
  assert.equal(rmt.length, 7);
});

test('os99 empty sequence is handled without crashing maps 43-49', () => {
  const sprites = loadSprites(spriteJson);
  const maps = loadMaps(mapJson);
  const os99 = sprites.get('os/_SPR_ANI_99');
  assert.equal(os99.parsed.sequences[0].frameCount, 0);
  assert.equal(safeDirectionParts(os99, 0, 0, 1), null);
  assert.throws(() => directionParts(os99, 0, 0, 1), RangeError);
  const catalog = new Set(manifestJson.records.map((r) => r.name).filter(Boolean));
  for (const mapId of [43, 44, 45, 46, 48, 49]) {
    const resolved = resolveMapAssets(maps.get(mapId), catalog);
    for (const item of resolved.sprites) {
      const def = sprites.get(item.sprite);
      assert.ok(def, `${item.sprite} defined`);
      safeDirectionParts(def, 0, 0, 1);
    }
  }
});

test('actual title PNGs carry tRNS that must be stripped before decode', () => {
  const manifest = loadManifest(manifestJson);
  for (const name of ['s/RPA', 's/RMT']) {
    for (const image of groupChildren(manifest, name).slice(0, 1)) {
      const bytes = new Uint8Array(readFileSync(new URL(`public/${image.src.slice(1)}`, root)));
      const { stripped } = stripPngTrns(bytes);
      assert.ok(stripped >= 1, `${name} keeps browser-visible tRNS`);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending-sighting.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending-sighting", async () => {
/** Focused canary for the ending-sighting dedup helper (pure, no browser).
 *
 * Guards the duplicate-suppression contract used by driveToGameoverBoundary:
 * pre-barrier and commit-branch captures of the same visible line must
 * record exactly once; real DOM observation stays in the driver.
 */

test('records the visible ending line sliced to 120 chars', () => {
  const seen = [];
  const key = noteEndingSighting(seen, '}엔딩1 [종극]& extra text here');
  assert.equal(key, '}엔딩1 [종극]& extra text here');
  assert.deepEqual(seen, ['}엔딩1 [종극]& extra text here']);
});

test('suppresses an identical second capture (pre-barrier + commit)', () => {
  const seen = [];
  assert.equal(noteEndingSighting(seen, '}엔딩1 [종극]&'), '}엔딩1 [종극]&');
  assert.equal(noteEndingSighting(seen, '}엔딩1 [종극]&'), null);
  assert.deepEqual(seen, ['}엔딩1 [종극]&']);
});

test('records distinct visible lines independently', () => {
  const seen = [];
  noteEndingSighting(seen, '}엔딩1 [종극]&');
  noteEndingSighting(seen, '엔딩1 이후 대사');
  assert.deepEqual(seen, ['}엔딩1 [종극]&', '엔딩1 이후 대사']);
});

test('ignores non-ending text and null safely', () => {
  const seen = [];
  assert.equal(noteEndingSighting(seen, '문을 세게 밀고 당겨 보았다.'), null);
  assert.equal(noteEndingSighting(seen, ''), null);
  assert.equal(noteEndingSighting(seen, null), null);
  assert.deepEqual(seen, []);
});

test('slices long lines to the 120-char evidence key', () => {
  const seen = [];
  const long = `엔딩1 ${'가'.repeat(200)}`;
  const key = noteEndingSighting(seen, long);
  assert.equal(key.length, 120);
  assert.deepEqual(seen, [long.slice(0, 120)]);
});

/** Canonical actually-ready terminal state (visible canvas + hidden panel + identity-bound receipt). */
const readyReceipt = (kind = 1, mapId = 109) => ({
  family: 'gameover', kind, nativeState: 3, revision: 7, generation: 7,
  sessionToken: 11, request: 5, occurrence: 2, paintSerial: 4,
  mapId, wait: 'gameover', pending: { type: 'gameover', id: kind },
  paintedAt: 1789035687350,
});
const readyIdentity = (kind = 1, mapId = 109) => ({
  family: 'gameover', kind, mapId, wait: 'gameover',
  pending: { type: 'gameover', id: kind },
  sessionToken: 11, request: 5, occurrence: 2,
  revision: 7, generation: 7, paintSerial: 4,
});
const readyTerminal = () => ({
  canvasVisible: true,
  panelVisible: false,
  heading: null,
  buttons: [],
  inspectorFull: '{"mapId": 109, "wait": "gameover"}',
  mapId: 109,
  wait: 'gameover',
  pending: { type: 'gameover', id: 1 },
  identity: readyIdentity(1, 109),
  receipt: readyReceipt(1, 109),
});

test('accepts the fully rendered terminal (visible canvas, hidden panel, identity-bound receipt)', () => {
  assert.equal(isTerminalGameoverReady(readyTerminal()), true);
});

test('delayed render: hidden text resolves only once actually visible', () => {
  // Mirrors the bounded poll: same snapshot must not pass until the
  // canvas is really shown with matching identity AND one actual
  // successful current paint receipt.
  const frames = [
    { ...readyTerminal(), canvasVisible: false, identity: null, receipt: null },
    { ...readyTerminal(), canvasVisible: true, identity: { ...readyIdentity(), paintSerial: 0 }, receipt: null },
    readyTerminal(),
  ];
  assert.deepEqual(frames.map(isTerminalGameoverReady), [false, false, true]);
});

test('rejects visible obsolete panel even with matching snapshot and receipt', () => {
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), panelVisible: true }), false);
});

test('rejects retired manual buttons and missing/stale/foreign receipts', () => {
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), buttons: ['새로운 시작 (2주차)'] }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: null }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: { ...readyReceipt(), kind: 0 } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: { ...readyReceipt(), pending: { type: 'gameover', id: 3 } } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: { ...readyReceipt(), pending: {} } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: { ...readyReceipt(), revision: -1 } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: { ...readyReceipt(), generation: 999999 } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: { ...readyReceipt(), sessionToken: 999999 } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: (() => { const r = { ...readyReceipt() }; delete r.paintedAt; return r; })() }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: { ...readyReceipt(), paintSerial: 3 } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), identity: null }), false);
});

test('rejects hidden canvas and mismatched inspector', () => {
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), canvasVisible: false }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), mapId: 108 }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), wait: 'dialogue' }), false);
});

test('rejects missing/wrong pending request', () => {
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), pending: null }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), pending: { type: 'gameover', id: 0 } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), pending: { type: 'gameover', id: 2 } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), pending: { type: 'minigame', id: 1 } }), false);
});

test('rejects null/non-object states', () => {
  assert.equal(isTerminalGameoverReady(null), false);
  assert.equal(isTerminalGameoverReady(undefined), false);
  assert.equal(isTerminalGameoverReady({}), false);
});

test('ending1 noter stays specific: ending2 text never records there', () => {
  const seen = [];
  assert.equal(noteEndingSighting(seen, '}엔딩2 [시작되는 악몽]&'), null);
  assert.deepEqual(seen, []);
  assert.equal(noteEndingSighting(seen, '}엔딩1 [종극]&'), '}엔딩1 [종극]&');
});

test('ending2 noter records only ending2 text with the same dedup contract', () => {
  const seen = [];
  const key = noteEnding2Sighting(seen, '}엔딩2 [시작되는 악몽]& extra');
  assert.equal(key, '}엔딩2 [시작되는 악몽]& extra');
  assert.equal(noteEnding2Sighting(seen, '}엔딩2 [시작되는 악몽]& extra'), null);
  assert.equal(noteEnding2Sighting(seen, '}엔딩1 [종극]&'), null);
  assert.equal(noteEnding2Sighting(seen, '문을 세게 밀고 당겨 보았다.'), null);
  assert.deepEqual(seen, ['}엔딩2 [시작되는 악몽]& extra']);
});

test('generic noter honors the caller pattern and the 120-char key', () => {
  const seen = [];
  const long = `엔딩2 ${'나'.repeat(200)}`;
  assert.equal(noteTerminalSighting(seen, long, /엔딩2/).length, 120);
  assert.equal(noteTerminalSighting(seen, long, /엔딩1/), null);
  assert.deepEqual(seen, [long.slice(0, 120)]);
});

/** Canonical kind-3 terminal state (visible canvas + hidden panel + identity-bound receipt). */
const readyKind3 = () => ({
  canvasVisible: true,
  panelVisible: false,
  heading: null,
  buttons: [],
  inspectorFull: '{"mapId": 110, "wait": "gameover"}',
  mapId: 110,
  wait: 'gameover',
  pending: { type: 'gameover', id: 3 },
  identity: readyIdentity(3, 110),
  receipt: readyReceipt(3, 110),
});

test('kind-3 readiness accepts the native canvas menu-return terminal', () => {
  assert.equal(isTerminalGameoverKindReady(readyKind3(), { expectId: 3, mapId: 110 }), true);
});

test('kind readiness rejects cross-kind/map/button/receipt mismatches', () => {
  assert.equal(isTerminalGameoverKindReady(readyKind3(), { expectId: 1, mapId: 110 }), false);
  assert.equal(isTerminalGameoverKindReady(readyKind3(), { expectId: 3, mapId: 109 }), false);
  assert.equal(isTerminalGameoverKindReady({ ...readyKind3(), buttons: ['메뉴로'] }, { expectId: 3, mapId: 110 }), false);
  assert.equal(isTerminalGameoverKindReady({ ...readyKind3(), receipt: null }, { expectId: 3, mapId: 110 }), false);
  assert.equal(isTerminalGameoverKindReady({ ...readyKind3(), canvasVisible: false }, { expectId: 3, mapId: 110 }), false);
  assert.equal(isTerminalGameoverKindReady({ ...readyKind3(), panelVisible: true }, { expectId: 3, mapId: 110 }), false);
  assert.equal(isTerminalGameoverKindReady({ ...readyKind3(), pending: { type: 'gameover', id: 1 } }, { expectId: 3, mapId: 110 }), false);
  assert.equal(isTerminalGameoverKindReady(null, { expectId: 3, mapId: 110 }), false);
  assert.equal(isTerminalGameoverKindReady(readyKind3(), {}), false);
});

test('retired manual visibility fields never satisfy readiness', () => {
  const legacy = {
    canvasVisible: true, panelVisible: true, heading: '게임 오버', newcycleVisible: true,
    buttons: ['새로운 시작 (2주차)'],
    mapId: 109, wait: 'gameover', pending: { type: 'gameover', id: 1 },
    identity: readyIdentity(1, 109),
    receipt: readyReceipt(1, 109),
  };
  assert.equal(isTerminalGameoverKindReady(legacy, { expectId: 1, mapId: 109 }), false);
});

test('chained case budget is an explicit realistic 35min bound', () => {
  assert.equal(CHAIN_TIMEOUT_MS, 2_100_000);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending0-native-terminal.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending0-native-terminal", async () => {
/** Focused native GO0 terminal consumer checks (no browser, no long run).
 *
 * Exercises the real newly used read-only consumer/predicates from
 * `tests/headless/fresh-ending0-route.mjs` with explicitly labeled
 * synthetic observation fixtures. Nothing here is a reached ending or a
 * browser proof: the actual ten-minute timeout run remains unverified and
 * must be owned separately by root.
 *
 * Covered contract (native automatic GO0, no manual confirmation):
 * - visible native canvas + hidden generic panel/zero manual offers,
 * - exact current GO0 paint receipt bound to the complete live identity on
 *   the SAME observation (M19/GO0, typed pending, revision/generation/
 *   request/sessionToken/occurrence/positive paint serial, integer
 *   nativeState 0..12),
 * - actual-source M19/F29 terminal snapshot (stopped timer, E110, F29),
 * - independently observed automatic retry destination M16 with the
 *   observed stopped timer at destination + stable followup, profile bit0,
 * - destination-bound evidence readback: the exact `"mapId": 16` substring
 *   captured from the final M16 inspector (proven by the unchanged
 *   maintained `validateEndingEvidence` policy; fabricated receipt prose
 *   rejects),
 * - negatives: missing/foreign/stale/partial receipt, legacy HTML offer
 *   only, wrong kind/map/F29 source, missing/wrong destination, running or
 *   missing destination timer, bad bank, no auto transition/second
 *   terminal, pending-before-painted.
 */

const PAINTED_AT = 1725960000000;

function liveIdentity(overrides = {}) {
  return {
    family: 'gameover',
    revision: 1,
    generation: 2,
    sessionToken: 7,
    request: 3,
    occurrence: 0,
    paintSerial: 1,
    kind: 0,
    wait: 'gameover',
    mapId: 19,
    pending: { type: 'gameover', id: 0 },
    ...overrides,
  };
}

function paintReceipt(live, overrides = {}) {
  return {
    family: 'gameover',
    kind: 0,
    nativeState: 0,
    revision: live.revision,
    generation: live.generation,
    sessionToken: live.sessionToken,
    request: live.request,
    occurrence: live.occurrence,
    paintSerial: live.paintSerial,
    paintedAt: PAINTED_AT,
    mapId: 19,
    wait: 'gameover',
    pending: { type: 'gameover', id: 0 },
    ...overrides,
  };
}

function nativeUi(live, receipt, overrides = {}) {
  return {
    canvasVisible: true,
    panelVisible: false,
    buttons: [],
    mapId: 19,
    wait: 'gameover',
    pending: { type: 'gameover', id: 0 },
    identity: live,
    receipt,
    ...overrides,
  };
}

function m19TerminalSnap(overrides = {}) {
  const events = new Array(14).fill(0);
  events[13] = 64; // E110 set (byte 13, bit 6)
  return {
    mapId: 19,
    funcId: 29,
    wait: 'gameover',
    pendingRequest: { type: 'gameover', id: 0 },
    timer: { minutes: 0, running: false },
    clearCount: 0,
    switches: { events },
    ...overrides,
  };
}

function m16Destination(overrides = {}) {
  return {
    mapId: 16,
    funcId: null,
    wait: null,
    queue: [],
    pendingRequest: null,
    timer: { minutes: 0, running: false },
    ...overrides,
  };
}

test('positive: current GO0 receipt + M19 source snapshot -> M16 destination + bit0', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding0TerminalReceiptCurrent(receipt, live), true);
  assert.equal(isEnding0NativeTerminalReady(nativeUi(live, receipt)), true);
  assert.equal(isTimeoutTerminalSnap(m19TerminalSnap()).ok, true);
  assert.equal(isEnding0RetryDestination(m16Destination()), true);
  assert.deepEqual(isEnding0ProfileTransition(null, [1, 0, 0]), { ok: true });
});

test('negatives: missing/foreign/stale/partial receipt and live identity fail', () => {
  const live = liveIdentity();
  const good = paintReceipt(live);
  assert.equal(isEnding0TerminalReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding0TerminalReceiptCurrent(good, null), false, 'missing live identity');
  assert.equal(
    isEnding0TerminalReceiptCurrent(paintReceipt(live, { sessionToken: 8 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding0TerminalReceiptCurrent(paintReceipt(live, { request: 4 }), live),
    false,
    'foreign request generation',
  );
  assert.equal(
    isEnding0TerminalReceiptCurrent(good, liveIdentity({ occurrence: 1 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding0TerminalReceiptCurrent(paintReceipt(live, { paintSerial: 1 }), liveIdentity({ paintSerial: 2 })),
    false,
    'stale paintSerial before new owner paint',
  );
  assert.equal(isEnding0TerminalReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding0TerminalReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding0TerminalReceiptCurrent(paintReceipt(live, { family: 'credits' }), live),
    false,
    'foreign family',
  );
  assert.equal(
    isEnding0TerminalReceiptCurrent(good, { ...live, pending: undefined }),
    false,
    'partial live identity without pending',
  );
  // Same-observation binding: receipt bound to a different live owner fails.
  assert.equal(isEnding0NativeTerminalReady(nativeUi(liveIdentity({ request: 9 }), good)), false);
});

test('negatives: legacy visible HTML offer only and wrong kind/map never pass', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const legacyOnly = nativeUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: [ENDING0_RETIRED_OFFER_BUTTON],
    heading: '게임 오버',
  });
  assert.equal(isEnding0NativeTerminalReady(legacyOnly), false, 'legacy HTML offer alone is not native proof');
  assert.equal(
    isEnding0NativeTerminalReady(nativeUi(live, receipt, { buttons: [ENDING0_RETIRED_OFFER_BUTTON] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding0NativeTerminalReady(nativeUi(live, receipt, { panelVisible: true })),
    false,
    'visible generic panel fails',
  );
  assert.equal(
    isEnding0NativeTerminalReady(nativeUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const kind1Live = liveIdentity({ kind: 1, pending: { type: 'gameover', id: 1 } });
  const kind1Receipt = paintReceipt(kind1Live, { kind: 1, pending: { type: 'gameover', id: 1 } });
  assert.equal(isEnding0TerminalReceiptCurrent(kind1Receipt, kind1Live), false, 'GO kind1 is not GO0');
  assert.equal(
    isEnding0NativeTerminalReady(nativeUi(kind1Live, kind1Receipt, {
      pending: { type: 'gameover', id: 1 },
    })),
    false,
    'wrong GO kind never passes the kind-0 consumer',
  );
  assert.equal(
    isEnding0NativeTerminalReady(nativeUi(live, receipt, { mapId: 20 })),
    false,
    'wrong map fails',
  );
  // Pending-before-painted is not success.
  assert.equal(isEnding0NativeTerminalReady(nativeUi(live, null)), false, 'typed pending without paint fails');
});

test('negatives: wrong M19/F29 source identity fails', () => {
  assert.equal(isTimeoutTerminalSnap(m19TerminalSnap({ mapId: 17 })).ok, false, 'M17 sibling rejected');
  assert.equal(isTimeoutTerminalSnap(m19TerminalSnap({ mapId: 20 })).ok, false, 'M20 sibling rejected');
  assert.equal(isTimeoutTerminalSnap(m19TerminalSnap({ mapId: 21 })).ok, false, 'M21 ending8 rejected');
  assert.equal(isTimeoutTerminalSnap(m19TerminalSnap({ funcId: 27 })).ok, false, 'wrong function rejected');
  assert.equal(
    isTimeoutTerminalSnap(m19TerminalSnap({ pendingRequest: { type: 'gameover', id: 1 } })).ok,
    false,
    'wrong GO kind rejected',
  );
  const e110Clear = new Array(14).fill(0);
  assert.equal(
    isTimeoutTerminalSnap(m19TerminalSnap({ switches: { events: e110Clear } })).ok,
    false,
    'clear E110 rejected',
  );
  assert.equal(
    isTimeoutTerminalSnap(m19TerminalSnap({ timer: { minutes: 10, running: true } })).ok,
    false,
    'running timer rejected',
  );
});

test('negatives: missing/wrong destination, no auto transition, second terminal', () => {
  assert.equal(isEnding0RetryDestination(m16Destination()), true);
  assert.equal(ENDING0_RETRY_MAP, 16, 'retry destination constant is M16');
  assert.equal(isEnding0RetryDestination({ ...m16Destination(), mapId: 19 }), false, 'missing destination');
  assert.equal(isEnding0RetryDestination({ ...m16Destination(), mapId: 17 }), false, 'wrong destination');
  assert.equal(
    isEnding0RetryDestination({ ...m16Destination(), wait: 'gameover', pendingRequest: { type: 'gameover', id: 0 } }),
    false,
    'no auto transition (still at GO wait) fails',
  );
  assert.equal(
    isEnding0RetryDestination({ ...m16Destination(), wait: 'credits' }),
    false,
    'second terminal occurrence (credits wait) fails',
  );
  assert.equal(
    isEnding0RetryDestination({ ...m16Destination(), error: { message: 'blocked' } }),
    false,
    'host error at destination fails',
  );
});

test('negatives: receipt nativeState must be integer 0..12 (source11 guard)', () => {
  const live = liveIdentity();
  assert.equal(isEnding0TerminalReceiptCurrent(paintReceipt(live), live), true, 'nativeState 0 accepted');
  assert.equal(
    isEnding0TerminalReceiptCurrent(paintReceipt(live, { nativeState: 12 }), live),
    true,
    'nativeState 12 accepted',
  );
  for (const [name, nativeState] of [
    ['missing nativeState', undefined],
    ['nativeState -1', -1],
    ['nativeState 999', 999],
    ['nativeState 1.5', 1.5],
  ]) {
    assert.equal(isEnding0TerminalReceiptCurrent(paintReceipt(live, { nativeState }), live), false, name);
  }
  assert.equal(
    isEnding0NativeTerminalReady(nativeUi(live, paintReceipt(live, { nativeState: 999 }))),
    false,
    'ready fails with out-of-range nativeState',
  );
});

test('negatives: retry destination requires the observed stopped timer', () => {
  assert.equal(isEnding0RetryDestination(m16Destination()), true, 'stopped timer accepted');
  assert.equal(
    isEnding0RetryDestination(m16Destination({ timer: { minutes: 10, running: true } })),
    false,
    'running timer at M16 rejected',
  );
  assert.equal(
    isEnding0RetryDestination(m16Destination({ timer: undefined })),
    false,
    'missing timer at M16 rejected',
  );
  assert.equal(
    isEnding0RetryDestination(m16Destination({ timer: { minutes: 0, running: true } })),
    false,
    'unstopped timer flag at M16 rejected',
  );
});

test('negatives: preexisting/wrong bit and altered unrelated bank/profile fail', () => {
  assert.deepEqual(isEnding0ProfileTransition(null, [1, 0, 0]), { ok: true });
  assert.equal(isEnding0ProfileTransition([1, 0, 0], [1, 0, 0]).ok, false, 'preexisting bit0 fails');
  assert.equal(isEnding0ProfileTransition(null, [2, 0, 0]).ok, false, 'wrong bit (bit1) fails');
  assert.equal(isEnding0ProfileTransition(null, [0, 0, 0]).ok, false, 'bit0 not set fails');
  assert.equal(isEnding0ProfileTransition(null, [1, 5, 0]).ok, false, 'altered unrelated bank fails');
  assert.equal(isEnding0ProfileTransition(null, [3, 0, 0]).ok, false, 'unexpected extra bit in byte0 fails');
});

/**
 * Explicitly labeled fake observation page (synthetic DOM fixture, not
 * gameplay): runs each reader's own evaluate callback against a stub
 * document the same way a real page runs it against the live DOM.
 */
function fakeObservationPage({ snap, status = '', live = null, receipt = null } = {}) {
  const pretty = JSON.stringify(snap, null, 2);
  const mainPre = { innerText: pretty, textContent: pretty };
  const identityPre = live ? { textContent: JSON.stringify(live) } : null;
  const receiptsPre = receipt ? { textContent: JSON.stringify([receipt]) } : null;
  const shownRect = () => ({ width: 800, height: 600 });
  const fakeDocument = {
    getElementById: (id) => {
      if (id === 'game') return { hidden: false, getBoundingClientRect: shownRect };
      if (id === 'panel-notice') return { hidden: true, querySelectorAll: () => [] };
      if (id === 'status') return { textContent: status };
      if (id === 'inspector') {
        return {
          innerText: pretty,
          querySelector: (sel) => {
            const s = String(sel);
            if (s.startsWith('pre:not')) return mainPre;
            if (s.includes('data-terminal-identity')) return identityPre;
            if (s.includes('data-terminal-receipts')) return receiptsPre;
            if (s === 'pre') return mainPre;
            return null;
          },
        };
      }
      return null;
    },
  };
  return {
    evaluate: async (fn, ...args) => {
      const prevDocument = globalThis.document;
      const prevStyle = globalThis.getComputedStyle;
      globalThis.document = fakeDocument;
      globalThis.getComputedStyle = () => ({ display: 'block', visibility: 'visible' });
      try {
        return fn(...args);
      } finally {
        if (prevDocument === undefined) delete globalThis.document;
        else globalThis.document = prevDocument;
        if (prevStyle === undefined) delete globalThis.getComputedStyle;
        else globalThis.getComputedStyle = prevStyle;
      }
    },
    waitForTimeout: async () => {},
  };
}

test('async consumer: native terminal observer executes on an observation fixture', async () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const snap = m19TerminalSnap();
  const page = fakeObservationPage({ snap, status: '탐색 중', live, receipt });
  const ui = await readEnding0NativeTerminalUi(page);
  assert.equal(ui.canvasVisible, true, 'fake canvas observed visible');
  assert.equal(ui.panelVisible, false, 'fake generic panel observed hidden');
  assert.deepEqual(ui.buttons, [], 'fake panel offers zero buttons');
  assert.equal(ui.mapId, 19, 'fake inspector snapshot parsed to M19');
  assert.equal(isEnding0NativeTerminalReady(ui), true, 'observed ui passes the native readiness consumer');
  assert.equal(isEnding0TerminalReceiptCurrent(ui.receipt, ui.identity), true, 'observed receipt binds live identity');
});

test('async consumer: destination observer + bound readback execute, validator proves', async () => {
  const snap = m16Destination();
  const status = '체크포인트';
  const page = fakeObservationPage({ snap, status });
  const ctx = { page, record() {} };
  const { destination, stable } = await awaitEnding0RetryDestination(ctx, 'fake-retry', {
    timeoutMs: 5000,
    stableMs: 0,
  });
  assert.equal(destination.mapId, 16, 'destination observed at M16');
  assert.equal(stable.mapId, 16, 'stable followup observed at M16');
  const destInspector = await readEnding0DestinationInspector(page);
  assert.ok(destInspector.inspectorFull.includes('"mapId": 16'), 'destination inspector text captured');
  const readback = ending0DestinationReadback(destInspector.inspectorFull, stable);
  assert.equal(readback, '"mapId": 16', 'readback is the exact destination-bound substring');
  assert.throws(
    () => ending0DestinationReadback('no map here', stable),
    /actually captured/,
    'readback without the captured substring throws',
  );
  assert.throws(
    () => ending0DestinationReadback(destInspector.inspectorFull, m19TerminalSnap()),
    /M16/,
    'readback against a non-destination snapshot throws',
  );

  // Unchanged maintained evidence policy (never the CLI/long campaign):
  // the consumer-derived readback proves ending 0 against runner-observed
  // terminal text + storage/origin gates.
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings) => JSON.stringify({ version: 1, endings });
  const observed = {
    eventsJson: [
      '{"caseStep":"fresh-ending0-newgame-start"}',
      '{"traceStep":"terminal-gameover0-ending0"}',
    ],
    terminalText: `${destInspector.inspectorFull}\n${status}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile([0, 0, 0]) },
    storageEnd: { 'roomofprey.profile': profile([1, 0, 0]) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  };
  const detailsFor = (terminalReadback) => ({
    coverage: { maps: [17, 19, 16], endings: [0], features: ['first-chapter', 'gas-timeout', 'ending0'] },
    mapsSeen: [17, 19, 16],
    endingEvidence: [{
      ending: 0,
      newgame: {
        action: 'native title rows then the unchanged first-chapter prefix to M19 idle and the natural gas expiry',
        trace: [
          { step: 'fresh-ending0-newgame-start', t: 1 },
          { step: 'terminal-gameover0-ending0', t: 2 },
        ],
      },
      terminal: { readback: terminalReadback, boundary: 'gameover-ending0-native-auto' },
      store: {
        key: 'roomofprey.profile',
        path: 'endings.0',
        encoding: 'native-ending-bank',
        bitMask: 1,
        before: 0,
        after: 1,
      },
    }],
  });
  const provenResult = validateEndingEvidence(detailsFor(readback), observed);
  assert.deepEqual(provenResult.proven, [0], 'destination-bound readback proves ending 0 under runner policy');
  assert.deepEqual(provenResult.unproven, [], 'no unproven entry for the consumer readback');
  const fabricated = 'native GO0 painted receipt paintSerial=1 occurrence=0 request=3 + M19 gameover snapshot';
  const rejectedResult = validateEndingEvidence(detailsFor(fabricated), observed);
  assert.deepEqual(rejectedResult.proven, [], 'fabricated receipt prose never proves');
  assert.equal(rejectedResult.unproven.length, 1, 'fabricated readback yields one unproven entry');
  assert.match(
    rejectedResult.unproven[0].reason,
    /not found in runner-observed terminal text/,
    'fabricated readback rejected for the exact maintained reason',
  );
});

test('route targets the native automatic consumer, not the retired HTML offer', () => {
  const source = fs.readFileSync(new URL('./headless/fresh-ending0-route.mjs', __TESTS_URL), 'utf8');
  assert.ok(source.includes('awaitEnding0NativeTerminalUi'), 'route observes the native automatic GO0 terminal');
  assert.ok(source.includes('awaitEnding0RetryDestination'), 'route observes the automatic M16 resolution');
  assert.ok(!source.includes("from './routes.mjs'") || !/awaitTerminalGameoverKindUi/.test(
    source.slice(source.indexOf("from './routes.mjs'") - 200, source.indexOf("from './routes.mjs'") + 50),
  ), 'route no longer uses the legacy HTML terminal helper import');
  assert.ok(source.includes(ENDING0_RETIRED_OFFER_BUTTON), 'retired offer kept only as a hidden canary');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/evidence-panels.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("evidence-panels", async () => {
/** Evidence-only panel visibility policy (Workstream 2).
 *
 * Behavior assertions only (hidden semantics), never literal-CSS mirroring:
 * - ordinary public play hides the duplicate read-only panels once the
 *   native notebook is available;
 * - existing ?inspect=1 diagnostic mode keeps them mounted/readable;
 * - native-unavailable fallback keeps them visible;
 * - public first render starts hidden so boot never flashes them, while
 *   genuine save-slot management stays visible.
 */

const ROOT = join(dirname(fileURLToPath(__TESTS_URL)), '..');

test('ordinary public play hides evidence panels once native is capable', () => {
  assert.equal(shouldShowEvidencePanels('', true), false);
  assert.equal(shouldShowEvidencePanels('?foo=1', true), false);
});

test('inspect diagnostic mode keeps evidence panels readable', () => {
  assert.equal(shouldShowEvidencePanels('?inspect=1', true), true);
  assert.equal(shouldShowEvidencePanels('?inspect', true), true);
  assert.equal(shouldShowEvidencePanels('?foo=1&inspect=1', true), true);
});

test('native-unavailable fallback keeps evidence panels visible', () => {
  assert.equal(shouldShowEvidencePanels('', false), true);
  assert.equal(shouldShowEvidencePanels('?inspect=1', false), true);
});

test('no test-only capability probe remains; policy stays a pure function', () => {
  const helper = fs.readFileSync(join(ROOT, 'src', 'packs', 'rop1', 'presentation', 'ui', 'evidence-panels.js'), 'utf8');
  assert.ok(!helper.includes('nativeEvidenceCapable'), 'test-only nativeEvidenceCapable probe removed');
  assert.ok(helper.includes('shouldShowEvidencePanels(search, nativeCapable = true)'), 'policy signature keeps nativeCapable default');
});

test('public first render starts evidence panels hidden without touching genuine controls', () => {
  const html = fs.readFileSync(join(ROOT, 'public', 'index.html'), 'utf8');
  const hiddenFlag = (id) => {
    const at = html.indexOf(`id="${id}"`);
    assert.ok(at >= 0, `${id} present`);
    const end = html.indexOf('>', at);
    assert.ok(end > at, `${id} tag closes`);
    return html.slice(at, end).includes('hidden');
  };
  // Evidence-only duplicates start hidden so boot never flashes them.
  for (const id of ['panel-profile', 'panel-inventory', 'panel-transfer', 'panel-chars', 'panel-keywords']) {
    assert.equal(hiddenFlag(id), true, `${id} starts hidden`);
  }
  // Genuine save-slot management stays visible; native-owned layers keep
  // their existing hidden ownership.
  assert.equal(hiddenFlag('panel-saves'), false, 'panel-saves stays visible');
  for (const id of ['panel-choice', 'panel-popup', 'panel-notice', 'panel-minigame']) {
    assert.equal(hiddenFlag(id), true, `${id} keeps existing hidden ownership`);
  }
});

test('app wires evidence visibility through hidden without clearing mounted data', () => {
  const chromeFrame = readRop1HostFile('src/packs/rop1/adapters/chrome-frame.js');
  assert.ok(chromeFrame.includes('shouldShowEvidencePanels(searchOf(c), artAvailable)'), 'chrome-frame feeds location search and art probe into evidence policy');
  assert.ok(chromeFrame.includes('nativeMenuArtAvailable(c)'), 'chrome-frame probes nativeMenuArtAvailable');
  assert.ok(!chromeFrame.includes('nativeEvidenceCapable'), 'chrome-frame never uses the removed test-only probe');
  // Every evidence panel toggles hidden from the same policy signal while
  // its mount* call stays intact (data never cleared).
  for (const stmt of [
    'panelInventory.hidden = !showEvidence',
    'panelTransfer.hidden = model === null || !showEvidence',
    'panelChars.hidden = !showEvidence',
    'panelKeywords.hidden = !showEvidence',
    'panelProfile.hidden = !showEvidence',
  ]) {
    assert.ok(chromeFrame.includes(stmt), `chrome-frame wires ${stmt}`);
  }
  for (const mount of ['mountInventory(', 'mountTransfer(', 'mountCharacters(', 'mountKeywords(', 'mountProfile(']) {
    assert.ok(chromeFrame.includes(mount), `chrome-frame still mounts ${mount}`);
  }
  // Genuine save-slot management is never gated by the evidence policy.
  assert.ok(chromeFrame.includes('panelSaves.hidden = false'), 'saves stay owned by the game screen');
  assert.ok(!chromeFrame.includes('panelSaves.hidden = !showEvidence'), 'evidence policy never touches saves');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/fit-geometry-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("fit-geometry-faithful", async () => {
/** Fit-geometry faithfulness: each pack's native LCD frame vs what the port serves.
 *
 * Provenance: the host instruction snapshots below are from each pack's v4 APK.
 * Container/Dex SHA and size pins now target v6; host re-derivation awaits W3/W5.
 * Every geometry fixture retains a SESSION dex read of that pack's OWN v4 APK
 * (const/high16 floats @248306/@248316, const/16 clamps @247158/@247200,
 * code_off 248280/246968, dex sha256) — packs 1-3 were NOT assumed to agree:
 * their APKs differ (fecceae0…/c7615b8b…/600eaef9…) while their wrappers came
 * back byte-identical, and pack 4 differs in exactly the transposed constants.
 * Static only: no browser, no images, geometry words and counts only.
 *
 * Verdict pinned here: ZERO disagreements. The shared 240:400 shell is a
 * correct generalisation for packs 1-3 (their natives are byte-identical, so
 * one shell is exactly right); pack 4 bypasses that shell on a separate
 * 400x240 path. If any assertion below fails, the matrix cells
 * pack2/fitGeometry and pack3/fitGeometry must NOT be called faithful.
 */

const here = dirname(fileURLToPath(__TESTS_URL));
const root = join(here, '..');
const load = (p) => JSON.parse(readFileSync(join(here, 'fixtures', 'fit-geometry-faithful', p), 'utf8'));
const p1 = load('pack1.json');
const p2 = load('pack2.json');
const p3 = load('pack3.json');
const p4 = load('pack4.json');

const shell = readFileSync(join(root, 'src', 'ui', 'frame-shell.js'), 'utf8');
const maps = readFileSync(join(root, 'src', 'resources', 'maps.js'), 'utf8');
const app = readRop1HostFile('src/packs/rop1/adapters/world-input.js');
const host4 = [
  readFileSync(join(root, 'src', 'packs', 'rop4', 'adapters', 'geometry.js'), 'utf8'),
  readFileSync(join(root, 'src', 'packs', 'rop4', 'adapters', 'session.js'), 'utf8'),
  readFileSync(join(root, 'src', 'packs', 'rop4', 'adapters', 'frontend-bridge.js'), 'utf8'),
].join('\n');
const hostShell = readFileSync(join(root, 'src', 'platform', 'shell', 'host-shell.js'), 'utf8');
const css = readFileSync(join(root, 'public', 'styles.css'), 'utf8');
const registry = readFileSync(join(root, 'src', 'game', 'registry.js'), 'utf8') + '\n' + readFileSync(join(root, 'src', 'game', 'packs', 'rop4-pack.js'), 'utf8');
const boot4 = readFileSync(join(root, 'src', 'packs', 'rop4', 'adapters', 'boot.js'), 'utf8');

test('packs 1-3 native geometry was fingerprinted per APK, not inherited', () => {
  for (const [name, f] of [['pack1', p1], ['pack2', p2], ['pack3', p3]]) {
    assert.equal(f.fingerprint.by.includes('own APK'), true, `${name}: read from its own APK`);
    assert.deepEqual(f.logical, { w: 240, h: 400 }, `${name}: native logical frame`);
    assert.equal(f.surface_changed.const_sx_float, 240.0, `${name}: v4 sx denominator @248306`);
    assert.equal(f.surface_changed.const_sy_float, 400.0, `${name}: v4 sy denominator @248316`);
    assert.equal(f.surface_changed.touchscale_rule, 'min(w/240,h/400)', `${name}: uniform min scale`);
    assert.equal(f.touch.clamp_x_max, 239, `${name}: v4 x clamp @247158`);
    assert.equal(f.touch.clamp_y_max, 399, `${name}: v4 y clamp @247200`);
    assert.equal(f.fit, 'letterbox', `${name}: letterbox, never crop/stretch`);
  }
  // Distinct APKs, identical wrappers: agreement is a measured result.
  assert.ok(p1.apk_sha256 !== p2.apk_sha256 && p2.apk_sha256 !== p3.apk_sha256, 'three distinct APKs');
  assert.equal(new Set([p1.dex_sha256, p2.dex_sha256, p3.dex_sha256]).size, 1, 'one shared wrapper identity');
});

test('pack 4 native is the transposed 400x240 landscape frame', () => {
  assert.equal(p4.fingerprint.by.includes('transposed'), true, 'pack4 read, not copied');
  assert.ok(p4.dex_sha256 !== p1.dex_sha256, 'pack4 wrapper differs from packs 1-3');
  assert.deepEqual(p4.logical, { w: 400, h: 240 }, 'native logical frame');
  assert.equal(p4.surface_changed.const_sx_float, 400.0, 'v4 sx denominator @248306');
  assert.equal(p4.surface_changed.const_sy_float, 240.0, 'v4 sy denominator @248316');
  assert.equal(p4.surface_changed.touchscale_rule, 'min(w/400,h/240)', 'uniform min scale');
  assert.equal(p4.touch.clamp_x_max, 399, 'v4 x clamp @247158');
  assert.equal(p4.touch.clamp_y_max, 239, 'v4 y clamp @247200');
});

test('shared shell produces the packs 1-3 native: 240x400, uniform min, centered', () => {
  assert.ok(shell.includes('FRAME_ASPECT = 240 / 400'), 'aspect is native 240/400');
  assert.ok(shell.includes('min(w/240, h/400)'), 'scale rule is native min(w/240,h/400)');
  assert.ok(shell.includes('(w - width) / 2'), 'marginX centered like native');
  assert.ok(shell.includes('(usableH - height) / 2'), 'marginY centered like native');
  assert.equal(LOGICAL_WIDTH, 240, 'backing width 240');
  assert.equal(LOGICAL_HEIGHT, 400, 'backing height 400');
  const classic = new ClassicRenderer(null, { nativeRgb565Presentation: false });
  assert.deepEqual([classic.fb.width, classic.fb.height], [240, 400], 'framebuffer bound to logical size');
  assert.ok(maps.includes('LOGICAL_WIDTH = 240') && maps.includes('LOGICAL_HEIGHT = 400'), 'maps logical 240x400');
  assert.ok(app.includes('Math.min(239,'), 'touch x clamps at native #239');
  assert.ok(app.includes('Math.min(399,'), 'touch y clamps at native #399');
  const portrait = css.split('}').filter((c) => c.includes('aspect-ratio: 240 / 400'));
  assert.ok(portrait.length >= 4, `shared 240/400 rules present (got ${portrait.length})`);
  for (const c of portrait) assert.ok(!c.includes('data-pack'), 'shared rule is not pack-scoped');
});

test('pack 4 bypasses the shared shell on its own 400x240 path', () => {
  // No landscape math lives in the shared portrait helper.
  assert.ok(!shell.includes('400 / 240'), 'shared helper stays portrait-only');
  assert.notEqual(LOGICAL_WIDTH, 400, 'shared logical frame is not landscape-wide');
  assert.equal(LOGICAL_WIDTH / LOGICAL_HEIGHT, 240 / 400, 'shared frame carries the portrait 240/400 ratio, not 400/240');
  // Registry + boot mount the landscape backing store, never the shared one.
  assert.ok(registry.includes('width: 400, height: 240'), 'registry logical 400x240');
  assert.ok(registry.includes("orientation: 'landscape'"), 'registry landscape lock');
  assert.ok(boot4.includes('canvas.width = logical.width'), 'pack-4 canvas bound to registry size');
  assert.ok(boot4.includes('canvas.height = logical.height'), 'pack-4 canvas bound to registry size');
  // Pointer projection uses native v6 FixedRenderGeometry (`projectRoP4TouchPoint`:
  // uniform min scale + centered letterbox margins + trunc + edge clamp) over the
  // LIVE halves (`logicalWidth: logicalW`, `logicalHeight: logicalH` from canvas.width/height,
  // audit `tap-mapping-bakes-400x240`: never baked literals).
  assert.ok(host4.includes('projectRoP4TouchPoint({') && host4.includes('logicalWidth: live.width') && host4.includes('logicalHeight: live.height'),
    'pack-4 touch projection delegates live canvas halves to projectRoP4TouchPoint');
  assert.ok(host4.includes('Math.min(viewW / lw, viewH / lh)')
    && host4.includes('Math.trunc((rawX - marginX) / scale)')
    && host4.includes('Math.trunc((rawY - marginY) / scale)'),
    'pack-4 FixedRenderGeometry uses uniform min scale, centered margins, and native truncation');
  assert.ok(host4.includes('host.canvas.width = mount.width') && host4.includes('host.canvas.height = mount.height'),
    'the session mounts the landscape halves at title time');
  // The landscape frame box is pack-4-scoped CSS only, behind the boot flag.
  const browserPorts = readFileSync(join(root, 'src', 'runtime', 'browser-ports.js'), 'utf8');
  assert.ok(browserPorts.includes('applyPackDocumentAttributes({') && hostShell.includes("root.setAttribute('data-pack', String(pack.id))"),
    'the runtime browser ports set the pack-4 flag');
  assert.ok(css.includes('html[data-pack="4"] .frame-wrap'), 'landscape frame override exists');
  assert.ok(css.includes('aspect-ratio: 400 / 240'), 'landscape ratio 400/240');
  for (const c of css.split('}').filter((x) => x.includes('400 / 240'))) {
    assert.ok(c.includes('data-pack'), 'every 400/240 rule is pack-4-scoped');
  }
});

test('no disagreement between any native and what the port serves', () => {
  // Width/height: natives {240,400,400,240} all reproduced above; scale rule:
  // uniform min on both paths (single touchScale / single CSS min()); origin:
  // rect/margin-relative top-left on both paths; letterbox: centered margins,
  // no crop, no stretch anywhere. A failure above names the disagreeing pair.
  assert.deepEqual([p1.logical, p2.logical, p3.logical], [{ w: 240, h: 400 }, { w: 240, h: 400 }, { w: 240, h: 400 }]);
  assert.deepEqual(p4.logical, { w: 400, h: 240 });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/load-host-repair.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("load-host-repair", async () => {
/** Bounded load/profile/timer host repair: real dependency chain, isolated memory fixtures.
 *
 * Uses the actual core import path (GameSession.importCheckpoint via
 * storage.loadGame), the actual map/sprite corpus, the real catalog-backed
 * characterData, and a custom current profile from the audit probe
 * (options [0,1,1,4,1], endings [2,128,192]). The custom profile and
 * insertItem-driven run setup are fixtures: they exercise the real
 * adapter/core path but are not fresh-gameplay proof. Verifies exact
 * restored timer 123456, strict malformed rejection, and failed-load
 * preservation at the storage seam (storage raw + live session untouched).
 * Actual loadFromSlot/swapSession chrome/commit seams are covered in
 * load-host-seam.test.js. The no-context canary documents the old
 * default-loss bug shape, not a passing old path.
 */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const fingerprint = fingerprintOf(manifest);

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

// Real host characterData shape (app.js boot): catalog-backed closures.
const characterData = {
  profileOfRow: (rowId) => getCharacterProfile(catalogs, rowId),
  profileName: (id) => getProfileName(catalogs, id),
};

// Custom current profile from the audit probe (stored-envelope shape).
const CURRENT_PROFILE = {
  format: 'roomofprey-profile-v1',
  version: 1,
  options: [0, 1, 1, 4, 1],
  endings: [2, 128, 192],
};

const memStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};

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

function saveIdleRun(storage, { timerRemainingMs = 123456, playtimeMs = 789000 } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  insertItem(session.game, 1);
  setSwitchEvent(session.game, 70, 1);
  saveGame(storage, 'manual:0', session, {
    fingerprint,
    timerRemainingMs,
    playtimeMs,
    mapTitle: '5층 시작의 관',
  });
  return session;
}

test('loadGame forwards current profile/characterData before entry; timer 123456 exact', () => {
  const storage = memStorage();
  saveIdleRun(storage, { timerRemainingMs: 123456, playtimeMs: 789000 });
  const restored = loadGame(storage, 'manual:0', {
    mapsJson,
    spritesJson,
    imageDimensions,
    profile: CURRENT_PROFILE,
    characterData,
  }, { fingerprint });
  // Exact host clocks from the envelope.
  assert.equal(restored.timerRemainingMs, 123456);
  assert.equal(restored.playtimeMs, 789000);
  assert.equal(restored.mapId, 0);
  assert.equal(restored.routeFlag, 0);
  // Current profile survives: all five options + all three ending bytes.
  const live = restored.session.exportProfile();
  assert.deepEqual(live.options, [0, 1, 1, 4, 1]);
  assert.deepEqual(live.endings, [2, 128, 192]);
  // Catalog dependency injected before saved-map entry (not transplanted).
  assert.ok(restored.session.characterData !== null);
  assert.equal(typeof restored.session.characterData.profileOfRow, 'function');
  assert.equal(typeof restored.session.characterData.profileName, 'function');
  // Only the saved run was imported.
  assert.deepEqual(restored.session.snapshot().inventory, [1]);
  assert.equal(getSwitchEvent(restored.session.game, 70), 1);
  // Entry flow already ran inside import (mapEnter effect drained or queued
  // exactly once); driving to idle keeps run data with no stale PC.
  driveIdle(restored.session);
  const snap = restored.session.snapshot();
  assert.ok(isRoomIdle(snap));
  assert.deepEqual(snap.queue, []);
});

test('old-bug negative canary: no profile context falls back to defaults', () => {
  const storage = memStorage();
  saveIdleRun(storage, { timerRemainingMs: 123456 });
  const restored = loadGame(storage, 'manual:0', { mapsJson, spritesJson, imageDimensions }, { fingerprint });
  const live = restored.session.exportProfile();
  assert.deepEqual(live.options, [5, 0, 0, 3, 0]);
  assert.deepEqual(live.endings, [0, 0, 0]);
  assert.equal(restored.session.characterData, null);
  // The repaired path above is NOT this shape; this canary pins the defect
  // the repair removes when the host forgets to forward its dependencies.
});

test('strict malformed checkpoints throw; storage raw and live session kept', () => {
  const storage = memStorage();
  const live = saveIdleRun(storage, { timerRemainingMs: 123456 });
  const liveBefore = live.snapshot();
  const rawBefore = storage.getItem(slotKey('manual:0'));
  const raw = JSON.parse(rawBefore);

  const cases = [];
  {
    const copy = JSON.parse(JSON.stringify(raw));
    copy.checkpoint.inventory = [999];
    cases.push(['bad inventory', copy]);
  }
  {
    const copy = JSON.parse(JSON.stringify(raw));
    copy.checkpoint.route = 5;
    cases.push(['bad route', copy]);
  }
  {
    const copy = JSON.parse(JSON.stringify(raw));
    copy.checkpoint.mapId = 999;
    cases.push(['unknown map', copy]);
  }
  {
    const copy = JSON.parse(JSON.stringify(raw));
    copy.checkpoint.eventBytes = ['bad'];
    cases.push(['non-u8 bank', copy]);
  }
  for (const [label, envelope] of cases) {
    storage.setItem(slotKey('manual:1'), JSON.stringify(envelope));
    assert.throws(
      () => loadGame(storage, 'manual:1', {
        mapsJson, spritesJson, imageDimensions, profile: CURRENT_PROFILE, characterData,
      }, { fingerprint }),
      Error,
      label,
    );
  }
  // Corrupt JSON is corruption, never an empty slot.
  storage.setItem(slotKey('manual:1'), '{broken');
  assert.throws(
    () => loadGame(storage, 'manual:1', {
      mapsJson, spritesJson, imageDimensions, profile: CURRENT_PROFILE, characterData,
    }, { fingerprint }),
    /corrupt/,
  );
  // Move-back-means line: native GameData_LoadGame 0x3bcdc binds no asset manifest hash.
  // The port previously rejected saves on asset rebuild with 'resource set changed'.
  // If loadGame ever throws /resource set changed/ on fingerprint mismatch, the save
  // loader regressed to invalidating saves on asset rebuilds.
  const restoredMismatched = loadGame(storage, 'manual:0', {
    mapsJson, spritesJson, imageDimensions, profile: CURRENT_PROFILE, characterData,
  }, { fingerprint: 'h53:deadbeef' });
  assert.equal(restoredMismatched.mapId, 0);
  // The valid slot raw is byte-identical and the live run untouched.
  assert.equal(storage.getItem(slotKey('manual:0')), rawBefore);
  assert.deepEqual(live.snapshot().inventory, liveBefore.inventory);
  assert.equal(live.snapshot().mapId, liveBefore.mapId);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-room-edge.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-room-edge", async () => {
/** Native room-edge selection and confirm dispatch (Cursor_CheckMapEdge 0x3089c).
 *
 * Geometry + signed-gate vectors below are synthetic contract probes over the
 * 15px inclusive bands with LEFT3/RIGHT4/UP1/DOWN2 priority — they pin the
 * disassembly transcription, they are NOT gameplay proof. The map8 cases are
 * fresh legal model replays (tracked FIRST_CHAPTER_ROUTE steps 1..50, actual
 * facade calls, simulated paint acknowledgment); real browser input/render
 * evidence stays with the browser runner.
 */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: first.width, h: first.height };
}
const spriteDefs = new Map(spritesJson.sprites.map((record) => [record.name, record]));
const mapsById = new Map(mapsJson.maps.map((map) => [map.id, map]));

assert.equal(ROOM_EDGE_BAND, 15);
assert.deepEqual(ROOM_EDGE_PRIORITY, [3, 4, 1, 2]);

// ---- synthetic geometry/gate contract vectors (not gameplay evidence) ----

function synthSnap(cursor, edgeMap, dims = { w: 206, h: 206 }) {
  return {
    error: null, wait: null, queue: [],
    cursor, viewport: { dims: { ...dims } }, edgeMap: [...edgeMap],
  };
}

function fixture(snap, { failEdge = null } = {}) {
  const calls = [];
  return {
    calls,
    session: {
      game: {},
      snapshot: () => snap,
      moveEdge(edge) {
        calls.push(edge);
        if (edge === failEdge) return false;
        const raw = snap.edgeMap[edge - 1] ?? -1;
        const signed = raw > 127 ? raw - 256 : raw;
        return signed > 0;
      },
    },
  };
}

test('synthetic: inclusive 15px bands on each side (one pixel outside fails)', () => {
  assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 100 }, [-1, -1, 13, -1])), 3);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 16, y: 100 }, [-1, -1, 13, -1])), 0);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 191, y: 100 }, [-1, -1, -1, 14])), 4);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 190, y: 100 }, [-1, -1, -1, 14])), 0);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 100, y: 15 }, [11, -1, -1, -1])), 1);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 100, y: 16 }, [11, -1, -1, -1])), 0);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 100, y: 191 }, [-1, 12, -1, -1])), 2);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 100, y: 190 }, [-1, 12, -1, -1])), 0);
});

test('synthetic: corner priority is horizontal-first, center is never eligible', () => {
  const all = [11, 12, 13, 14];
  assert.equal(eligibleRoomEdge(synthSnap({ x: 100, y: 100 }, all)), 0);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 15 }, all)), 3);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 191, y: 15 }, all)), 4);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 191 }, all)), 3);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 191, y: 191 }, all)), 4);
});

test('synthetic: disabled horizontal falls back only to a geometrically eligible vertical', () => {
  assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 15 }, [11, -1, 0, -1])), 1);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 191 }, [-1, 12, 255, -1])), 2);
  // Disabled horizontal with no vertical band: none, never a far-side edge.
  assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 100 }, [-1, 12, 0, -1])), 0);
});

test('synthetic: signed gates 0/-1/128/255 disable, 127 enables', () => {
  for (const raw of [0, -1, 128, 255]) {
    assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 100 }, [-1, -1, raw, -1])), 0, `raw ${raw}`);
  }
  assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 100 }, [-1, -1, 127, -1])), 3);
});

test('synthetic: dimensions are world dims, not the 240px screen width', () => {
  const all = [11, 12, 13, 14];
  const wide = { w: 340, h: 206 };
  assert.equal(eligibleRoomEdge(synthSnap({ x: 325, y: 100 }, all, wide)), 4);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 225, y: 100 }, all, wide)), 0);
});

test('synthetic: selected edge dispatches once; false never probes another edge', () => {
  const snap = synthSnap({ x: 15, y: 100 }, [11, 12, 13, 14]);
  const { session, calls } = fixture(snap, { failEdge: 3 });
  assert.deepEqual(tryRoomEdge(session, snap), { edge: 3, dispatched: false });
  assert.deepEqual(calls, [3]);
});

test('synthetic: no eligible edge dispatches nothing and calls nothing', () => {
  const snap = synthSnap({ x: 100, y: 100 }, [11, 12, 13, 14]);
  const { session, calls } = fixture(snap);
  assert.deepEqual(tryRoomEdge(session, snap), { edge: null, dispatched: false });
  assert.deepEqual(calls, []);
});

test('tryRoomEdge keeps the busy guard', () => {
  const session = freshGame();
  drive(session);
  assert.throws(
    () => tryRoomEdge(session, { ...session.snapshot(), wait: 'dialogue', queue: [] }),
    /room busy/,
  );
});

// ---- fresh legal route into map 8 (tracked FIRST_CHAPTER_ROUTE steps 1..50) ----

const freshGame = () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  return session;
};

function drive(session, maxSteps = 40000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      default: session.tick(); break;
    }
  }
}

function hittablePoint(session, eventId) {
  const snap = session.snapshot();
  const map = mapsById.get(snap.mapId);
  const layout = resolveSceneLayout(map, snap);
  const candidates = [];
  for (const zone of layout.zones) {
    if (zone.enabled !== false) candidates.push({ eventId: zone.eventId, rect: zone });
  }
  for (const door of layout.doors) candidates.push({ eventId: door.eventId, rect: door });
  for (const sprite of layout.sprites) {
    if (sprite.eventId === null || sprite.eventId === undefined || !sprite.visible) continue;
    const rect = spriteCollisionRect(
      spriteDefs.get(mapSpriteName(sprite.resourceId)), sprite.x, sprite.y, sprite.seq,
    ) ?? { x: sprite.x - 1, y: sprite.y - 1, w: 2, h: 2 };
    candidates.push({ eventId: sprite.eventId, rect });
  }
  for (const candidate of candidates) {
    if (candidate.eventId !== eventId) continue;
    const rect = candidate.rect;
    for (const fx of [0.5, 0.1, 0.9]) {
      for (const fy of [0.5, 0.1, 0.9]) {
        const point = { x: rect.x + Math.max(0, rect.w) * fx, y: rect.y + Math.max(0, rect.h) * fy };
        if (hitTest(point, snap, map, spriteDefs)?.eventId === eventId) return point;
      }
    }
  }
  throw new Error(`no hittable event ${eventId} on map ${snap.mapId}`);
}

function ownedSlot(session, type) {
  const slot = session.snapshot().inventory.indexOf(type);
  if (slot < 0) throw new Error(`item ${type} not acquired`);
  return slot;
}

/** Replay tracked legal steps 1..50 (fresh start lands on map 8 idle). */
function replayToMap8() {
  const session = freshGame();
  drive(session);
  const steps = FIRST_CHAPTER_ROUTE.slice(0, 50);
  assert.equal(steps.length, 50);
  for (const step of steps) {
    const action = step.action;
    if (action.inspect !== undefined || action.use !== undefined) {
      const point = hittablePoint(session, action.inspect);
      if (action.use !== undefined) {
        const slot = ownedSlot(session, action.use);
        if (action.transferRow !== undefined) {
          transferItemTo(session, session.snapshot(), catalogs, slot, action.transferRow);
        }
        if (action.transferred === true || action.transferRow !== undefined) {
          useTransferredItemOn(session, action.inspect);
        } else {
          useItemOn(session, slot, action.inspect);
        }
      } else {
        inspectAt(session, point, session.snapshot(), mapsById.get(session.snapshot().mapId), spriteDefs);
      }
    } else if (action.transfer !== undefined) {
      transferItemTo(session, session.snapshot(), catalogs,
        ownedSlot(session, action.transfer.item), action.transfer.row);
    } else if (action.char !== undefined) {
      selectUseCharacter(session, session.snapshot(), catalogs, action.char);
    } else if (action.combine !== undefined) {
      combineItems(session, catalogs, ...action.combine.map((type) => ownedSlot(session, type)));
    } else if (action.disassemble !== undefined) {
      disassembleItem(session, catalogs, ownedSlot(session, action.disassemble));
    } else if (action.edge !== undefined) {
      session.moveEdge(action.edge);
    } else {
      throw new Error(`replay: unknown action ${JSON.stringify(action)}`);
    }
    drive(session);
    assert.equal(session.snapshot().mapId, step.after, `step ${step.n} reaches map ${step.after}`);
  }
  const snap = session.snapshot();
  assert.equal(snap.mapId, 8);
  assert.ok(isRoomIdle(snap));
  assert.deepEqual(snap.inventory, [21, 22]);
  return session;
}

test('legal map8: wrong-side left push never exits; confirm is a no-op', () => {
  const session = replayToMap8();
  const useBefore = [...session.snapshot().useData];
  let move;
  for (let n = 0; n < 100; n += 1) {
    move = movePlayerCursor(session, session.snapshot(), -1, 0);
    if (move.atEdge) break;
  }
  assert.equal(move.atEdge, true);
  const before = session.snapshot();
  assert.equal(before.mapId, 8);
  assert.ok(before.cursor.x <= ROOM_EDGE_BAND);
  assert.deepEqual(before.edgeMap, [-1, 2, -1, -1]);
  // Native left is disabled and the cursor is nowhere near the down band.
  assert.equal(eligibleRoomEdge(before), 0);
  assert.deepEqual(tryRoomEdge(session, before), { edge: null, dispatched: false });
  drive(session);
  const after = session.snapshot();
  assert.equal(after.mapId, 8);
  assert.ok(isRoomIdle(after));
  assert.deepEqual(after.inventory, [21, 22]);
  assert.deepEqual(after.useData, useBefore);
});

test('legal map8: down-band movement alone stays; one confirm exits 8->7 via script', () => {
  const session = replayToMap8();
  // Arm an item: the edge path must never route through object inspection.
  const slot = ownedSlot(session, 21);
  pickUseSlot(session, slot);
  const armed = [...session.snapshot().useData];
  assert.deepEqual(armed, [21, slot, 0], 'item armed before the edge leave');
  session.inspect = () => { throw new Error('edge confirm must not inspect'); };
  let firstBand = null;
  let move;
  for (let n = 0; n < 100; n += 1) {
    move = movePlayerCursor(session, session.snapshot(), 0, 1);
    const snap = session.snapshot();
    assert.equal(snap.mapId, 8, 'directional movement never transitions');
    if (firstBand === null && eligibleRoomEdge(snap) === 2) {
      firstBand = { x: snap.cursor.x, y: snap.cursor.y, atEdge: move.atEdge };
    }
    if (move.atEdge) break;
  }
  assert.ok(firstBand, 'down band becomes eligible before the full clamp');
  const h = session.snapshot().viewport.dims.h;
  assert.ok(firstBand.y >= h - ROOM_EDGE_BAND);
  const before = session.snapshot();
  assert.equal(before.mapId, 8);
  assert.equal(eligibleRoomEdge(before), 2);
  const calls = [];
  const inner = session.moveEdge.bind(session);
  session.moveEdge = (edge) => { calls.push(edge); return inner(edge); };
  assert.deepEqual(tryRoomEdge(session, before), { edge: 2, dispatched: true });
  assert.deepEqual(calls, [2]);
  drive(session);
  const after = session.snapshot();
  assert.equal(after.mapId, 7);
  assert.ok(isRoomIdle(after));
  assert.deepEqual(after.inventory, [21, 22]);
  assert.deepEqual(calls, [2], 'one chosen edge dispatch, no fallback, no inspect');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-startup-splash.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-startup-splash", async () => {
/** Original HandsOn startup splash regressions (finite, source-derived).
 *
 * Exercises the real consumed seams — the actual controller from
 * `src/packs/rop1/presentation/ui/native-startup-splash.js` with the actual painter from
 * `src/packs/rop1/presentation/render/native-startup-splash.js` and the real manifest bytes —
 * never source regex or implementation mirrors:
 * - exact geometry/child identity (white 240x400, p/RMH children 4/5 at
 *   (120,142)/(120,220) anchor 0x11, native odd-width top-lefts, exact
 *   SHA/dimension/format records);
 * - clock boundary 0/50/51 (paint-first, 50 remains, 51 finishes only
 *   after its splash draw; no counting before the first accepted
 *   presentation; one step per tick);
 * - failed/stale preflight and late paint (validation throws before any
 *   visible write; mismatched receipts and retired owners commit nothing;
 *   no title callback fires early);
 * - exclusive Null input owner (early keys/repeats/touch inert, chrome
 *   aliases preserved, editables/modifiers/IME untouched);
 * - in-memory once-per-boot (no storage/profile access of any kind;
 *   retire is terminal, never replayed).
 */

const manifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

function rmhItems() {
  const record = manifestJson.records.find((r) => r.name === 'p/RMH');
  assert.ok(record, 'p/RMH record exists');
  const byId = new Map(manifestJson.images.map((img) => [img.id, img]));
  return [record.imageIds[4], record.imageIds[5]].map((id) => {
    const img = byId.get(id);
    return { id: img.id, width: img.width, height: img.height, format: img.format };
  });
}

function fakeCtx() {
  return {
    calls: [],
    globalAlpha: 1,
    fillStyle: '',
    save() { this.calls.push(['save']); },
    restore() { this.calls.push(['restore']); },
    fillRect(...a) { this.calls.push(['fillRect', ...a]); },
    drawImage(...a) { this.calls.push(['drawImage', ...a]); },
  };
}

function driveTo(splash, target) {
  splash.notePaintSuccess(splash.counter);
  while (splash.counter < target) {
    splash.advance();
    assert.equal(splash.notePaintSuccess(splash.counter), true);
  }
}

// ---- exact geometry / child identity (real plan + real manifest) ----

test('splash plan is the exact original composition', () => {
  const plan = buildStartupSplashPlan();
  assert.equal(plan.group, 'p/RMH');
  assert.equal(plan.background, '#ffffff');
  assert.equal(plan.w, 240);
  assert.equal(plan.h, 400);
  assert.equal(plan.children.length, 2);
  const [ea, mobile] = plan.children;
  assert.deepEqual({ ...ea }, {
    child: 4, sha: SPLASH_EA_SHA, w: 69, h: 78, x: 120, y: 142, anchor: 0x11,
  });
  assert.deepEqual({ ...mobile }, {
    child: 5, sha: SPLASH_MOBILE_SHA, w: 79, h: 17, x: 120, y: 220, anchor: 0x11,
  });
  assert.equal(SPLASH_GROUP, 'p/RMH');
  assert.equal(SPLASH_CHILD_EA, 4);
  assert.equal(SPLASH_CHILD_MOBILE, 5);
  assert.equal(SPLASH_ANCHOR, 0x11);
  // Native integer odd-width anchor: 120-(69>>1)=86, 120-(79>>1)=81.
  assert.deepEqual(splashChildTopLeft(ea), [86, 142]);
  assert.deepEqual(splashChildTopLeft(mobile), [81, 220]);
});

test('manifest carries the exact original children at p/RMH[4..5]', () => {
  const record = manifestJson.records.find((r) => r.name === 'p/RMH');
  assert.equal(record.sha256, '351232443f33554761458050994e99b5344719b464493c71062b4b476d064bca');
  assert.equal(record.imageIds[4], SPLASH_EA_SHA);
  assert.equal(record.imageIds[5], SPLASH_MOBILE_SHA);
  assert.equal(validateStartupSplashItems(rmhItems()), true);
  assert.throws(() => validateStartupSplashItems([{ ...rmhItems()[0], width: 70 }, rmhItems()[1]]), /dimensions/);
  assert.throws(() => validateStartupSplashItems([{ ...rmhItems()[0], id: 'x' }, rmhItems()[1]]), /identity/);
  assert.throws(() => validateStartupSplashItems([rmhItems()[0]]), /p\/RMH\[4\.\.5\]/);
});

// ---- clock boundary 0/50/51 ----

test('counter paints first: 50 remains, 51 finishes only after its draw', () => {
  const splash = createStartupSplash({ token: 7 });
  assert.equal(splash.counter, 0);
  assert.equal(splash.presented, false);
  assert.equal(splash.advance(), 0); // pre-presentation ticks never count
  assert.equal(splash.notePaintSuccess(0), true); // first counter-0 paint
  assert.equal(splash.presented, true);
  assert.equal(splash.notePaintSuccess(1), false); // wrong counter: no presentation
  driveTo(splash, 50);
  assert.equal(splash.counter, 50);
  assert.equal(shouldRemainSplash(50), true);
  assert.equal(shouldFinishSplash(50), false);
  assert.equal(splash.shouldFinishAfterPaint(50), false);
  assert.equal(splash.markFinished(), false); // 50 must not hand off
  splash.advance();
  assert.equal(splash.counter, 51);
  assert.equal(splash.notePaintSuccess(51), true); // final splash draw first
  assert.equal(shouldRemainSplash(51), false);
  assert.equal(shouldFinishSplash(51), true);
  assert.equal(splash.shouldFinishAfterPaint(51), true);
  assert.equal(splash.markFinished(), true);
  assert.equal(splash.isActive(), false);
  assert.throws(() => shouldRemainSplash(1.5), TypeError);
  assert.throws(() => shouldFinishSplash('51'), TypeError);
  assert.equal(SPLASH_COUNTER_LIMIT, 50);
  assert.equal(SPLASH_CADENCE_MS, 50);
});

test('cadence gate is one nominal step per scheduled tick, never catch-up', () => {
  assert.equal(splashTickDue(1000, 1049), false);
  assert.equal(splashTickDue(1000, 1050), true);
  assert.equal(splashTickDue(1000, 9000), true); // due once: host re-anchors
  assert.throws(() => splashTickDue(0, 100, 0), RangeError);
});

// ---- failed/stale preflight and late paint ----

test('failed validation commits zero visible writes', () => {
  const ctx = fakeCtx();
  assert.throws(() => paintStartupSplashFrame(ctx, null, { width: 79, height: 17 }), /unavailable/);
  assert.throws(() => paintStartupSplashFrame(ctx, { width: 0, height: 78 }, { width: 79, height: 17 }), /unavailable/);
  assert.deepEqual(ctx.calls, []);
  assert.throws(() => validateStartupSplashDecoded({ width: 69, height: 78 }, null), /unavailable/);
});

test('successful paint fills white then draws both children unscaled', () => {
  const ctx = fakeCtx();
  const ea = { width: 69, height: 78 };
  const mobile = { width: 79, height: 17 };
  assert.equal(paintStartupSplashFrame(ctx, ea, mobile), 'painted');
  assert.deepEqual(ctx.calls[0], ['fillRect', 0, 0, 240, 400]);
  assert.equal(ctx.calls.filter(([op]) => op === 'drawImage').length, 2);
  const [, eaDraw, mobileDraw] = ctx.calls.filter(([op]) => op === 'drawImage' || op === 'fillRect');
  assert.deepEqual(eaDraw.slice(1), [ea, 86, 142]);
  assert.deepEqual(mobileDraw.slice(1), [mobile, 81, 220]);
});

test('private staging commits nothing visible by construction', () => {
  const stagedCtx = fakeCtx();
  const doc = {
    createElement: (tag) => {
      assert.equal(tag, 'canvas');
      return { width: 0, height: 0, getContext: () => stagedCtx };
    },
  };
  const frame = composeStartupSplashFrame(doc, { width: 69, height: 78 }, { width: 79, height: 17 });
  assert.equal(frame.width, 240);
  assert.equal(frame.height, 400);
  assert.ok(stagedCtx.calls.some(([op]) => op === 'fillRect'));
  assert.throws(() => composeStartupSplashFrame(null, { width: 1, height: 1 }, { width: 1, height: 1 }), TypeError);
});

test('stale receipts and retired owners commit nothing and never hand off', () => {
  assert.equal(splashReceiptCurrent(3, 3), true);
  assert.equal(splashReceiptCurrent(3, 4), false);
  assert.equal(splashReceiptCurrent(0, 0), false);
  const splash = createStartupSplash({ token: 3 });
  driveTo(splash, 51);
  splash.retire();
  assert.equal(splash.isActive(), false);
  assert.equal(splash.advance(), 51); // retired: no further counting
  assert.equal(splash.notePaintSuccess(51), false); // late paint rejected
  assert.equal(splash.markFinished(), false);
});

// ---- exclusive Null input owner (real decisions, no title callback) ----

test('early gameplay input is consumed; chrome/editables stay untouched', () => {
  let titleCalls = 0;
  const toTitle = () => { titleCalls += 1; };
  for (const action of ['confirm', 'cancel', 'chars', 'keywords', 'quicksave', 'cursor-reset',
    'cycle-item', 'transfer', 'inventory', 'minimap', 'up', 'down', 'left', 'right']) {
    assert.equal(splashKeyDecision(action), 'consume', action);
  }
  assert.equal(splashKeyDecision('sound'), 'chrome');
  assert.equal(splashKeyDecision('fullscreen'), 'chrome');
  // Repeats of inert actions stay inert (host drops non-repeatable ones
  // before reaching here; held directions remain consumed, never actions).
  const inert = (key, extra = {}) => ({
    key, target: { tagName: 'BODY' }, defaultPrevented: false,
    ctrlKey: false, altKey: false, metaKey: false, isComposing: false, repeat: false, ...extra,
  });
  assert.equal(splashRawKeyRoute(inert('#')), 'consume');
  assert.equal(splashRawKeyRoute(inert('*')), 'consume');
  assert.equal(splashRawKeyRoute(inert('#', { repeat: true })), null);
  assert.equal(splashRawKeyRoute(inert('#', { ctrlKey: true })), null);
  assert.equal(splashRawKeyRoute(inert('#', { isComposing: true })), null);
  assert.equal(splashRawKeyRoute(inert('#', { defaultPrevented: true })), null);
  assert.equal(splashRawKeyRoute(inert('#', { target: { tagName: 'INPUT' } })), null);
  assert.equal(splashRawKeyRoute(inert('#', { target: { isContentEditable: true } })), null);
  assert.equal(splashRawKeyRoute({ ...inert('Enter'), target: { tagName: 'BUTTON' } }), null);
  assert.equal(splashRawKeyRoute(inert('a')), null);
  assert.equal(splashRawKeyRoute(null), null);
  assert.equal(titleCalls, 0); // nothing forwarded while the splash owns input
});

// ---- full consumed integration: paint loop to exactly-once handoff ----

test('consumed loop paints 0..51 then hands off exactly once', () => {
  const splash = createStartupSplash({ token: 11 });
  const ctx = fakeCtx();
  const ea = { width: 69, height: 78 };
  const mobile = { width: 79, height: 17 };
  let handoffs = 0;
  const maybeHandoff = () => {
    if (splash.shouldFinishAfterPaint(splash.counter) && splash.markFinished()) {
      splash.retire();
      handoffs += 1;
      return true;
    }
    return false;
  };
  // Counter-0 first paint (loader process equivalent).
  assert.equal(paintStartupSplashFrame(ctx, ea, mobile), 'painted');
  assert.equal(splash.notePaintSuccess(0), true);
  assert.equal(maybeHandoff(), false);
  for (let step = 0; step < 60; step += 1) {
    splash.advance();
    assert.equal(paintStartupSplashFrame(ctx, ea, mobile), 'painted');
    assert.equal(splash.notePaintSuccess(splash.counter), true);
    if (maybeHandoff()) break;
  }
  assert.equal(splash.counter, 51);
  assert.equal(handoffs, 1);
  assert.equal(maybeHandoff(), false); // retired: never a second handoff
  const paints = ctx.calls.filter(([op]) => op === 'fillRect').length;
  assert.equal(paints, 52); // counters 0..51 each painted exactly once
});

// ---- in-memory once per boot: no storage, no replay ----

test('splash lifecycle touches no storage and never replays', () => {
  const throwing = new Proxy({}, {
    get: () => { throw new Error('splash must not touch storage'); },
  });
  const prior = globalThis.localStorage;
  globalThis.localStorage = throwing;
  try {
    const splash = createStartupSplash({ token: 1 });
    driveTo(splash, 51);
    assert.equal(splash.markFinished(), true);
    splash.retire();
    assert.equal(splash.isActive(), false);
  } finally {
    if (prior === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prior;
  }
  // Same-page return: the retired owner stays retired; only a fresh boot
  // (new owner) can present again — never an automatic replay.
  const retired = createStartupSplash({ token: 1 });
  retired.notePaintSuccess(0);
  retired.retire();
  assert.equal(retired.isActive(), false);
  assert.equal(retired.advance(), 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-terminal-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-terminal-host", async () => {
/** Isolated native terminal host tests (GO/credits/ranking/exit ownership).
 *
 * Covers the small pure host module plus owner-guard integration over the
 * accepted component APIs with stub renderers/sessions. No product test
 * setters, no VM mutation, no network, no long routes.
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const sprites = loadSprites(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'sprites.json'), 'utf8')));
const linked = loadLinkedText(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'linked-text.json'), 'utf8')));

function stubImage() {
  return { stub: 'image' };
}

function stubRenderer() {
  const calls = [];
  return {
    calls,
    font: {
      drawGlyph() { return 7; },
      drawLine() { return { width: 0, drawn: 0 }; },
      measureLine(text) { return { width: String(text).length * 7, items: [] }; },
    },
    ctx: {
      globalAlpha: 1,
      fillStyle: '',
      fillRect(...args) { calls.push(['fillRect', ...args]); },
    },
    clear() { calls.push(['clear']); },
    drawAnchored(img, x, y, anchor, alpha) { calls.push(['icon', x, y, anchor, alpha]); },
    drawSpriteParts(images, parts, x, y, alpha) { calls.push(['sprite', x, y, parts.length, alpha]); },
    drawRunText(text, x, y, color, align) { calls.push(['text', text, x, y, color, align]); },
  };
}

test('terminal waits own only gameover/credits', () => {
  assert.equal(isTerminalWait('gameover'), true);
  assert.equal(isTerminalWait('credits'), true);
  assert.equal(isTerminalWait('dialogue'), false);
  assert.equal(isTerminalWait(null), false);
});

test('game input interception keeps only chrome keys', () => {
  assert.equal(shouldInterceptGameAction('fullscreen'), false);
  assert.equal(shouldInterceptGameAction('sound'), false);
  for (const action of ['confirm', 'cancel', 'up', 'down', 'left', 'right', 'inventory', 'transfer', 'chars', 'keywords', 'minimap', 'quicksave', 'cursor-reset', 'cycle-item']) {
    assert.equal(shouldInterceptGameAction(action), true);
  }
});

test('pending keys bind session object + kind + occurrence', () => {
  const ref = {};
  const key = terminalPendingKey({ sessionRef: ref, wait: 'gameover', pendingId: 1, occurrence: 3 });
  assert.equal(key.sessionRef, ref);
  assert.equal(key.pendingId, 1);
  assert.throws(() => terminalPendingKey({ sessionRef: null, wait: 'gameover', pendingId: 0, occurrence: 0 }), TypeError);
  assert.throws(() => terminalPendingKey({ sessionRef: ref, wait: 'dialogue', pendingId: 0, occurrence: 0 }), RangeError);
});

test('GO asset groups use exact banks', () => {
  assert.deepEqual({ ...gameOverAssetGroups(0) }, { rec: 's/REC0', rem: 's/REM0' });
  assert.deepEqual({ ...gameOverAssetGroups(2) }, { rec: 's/REC1', remMini: 's/REM1', remTitle: 's/REM2' });
  assert.throws(() => gameOverAssetGroups(4), RangeError);
});

test('receipts validate current owner only; stale/wrong-kind/zero-paint fail', () => {
  const live = {
    family: 'gameover',
    revision: 5, generation: 5, sessionToken: 9, request: 5, occurrence: 2,
    paintSerial: 4, kind: 1, wait: 'gameover', mapId: 109,
    pending: { type: 'gameover', id: 1 },
  };
  const good = createTerminalReceipt({
    family: 'gameover', kind: 1, nativeState: 3, revision: 5, generation: 5,
    sessionToken: 9, request: 5, occurrence: 2, paintSerial: 4,
    mapId: 109, wait: 'gameover', pending: { type: 'gameover', id: 1 },
  });
  assert.equal(isCurrentTerminalReceipt(good, live), true);
  assert.equal(isCurrentTerminalReceipt({ ...good, revision: 4 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, kind: 0 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, mapId: 110 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, wait: 'credits' }, live), false);
  assert.equal(isCurrentTerminalReceipt(null, live), false);
  assert.equal(isCurrentTerminalReceipt(good, null), false);
  // Six frozen canaries plus occurrence/paint-seal canaries.
  assert.equal(isCurrentTerminalReceipt({ ...good, pending: { type: 'gameover', id: 3 } }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, pending: {} }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, revision: -1 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, generation: 999999 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, sessionToken: 999999 }, live), false);
  assert.equal(
    isCurrentTerminalReceipt((() => { const r = { ...good }; delete r.paintedAt; return r; })(), live),
    false,
  );
  assert.equal(isCurrentTerminalReceipt({ ...good, request: 6 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, occurrence: 1 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, paintSerial: 3 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, paintSerial: 0 }, live), false);
  assert.equal(isCurrentTerminalReceipt(good, { ...live, paintSerial: 0 }), false);
  assert.throws(() => createTerminalReceipt({
    family: 'gameover', kind: 9, nativeState: 0, revision: 0, generation: 0,
    sessionToken: 0, request: 0, occurrence: 0, paintSerial: 1,
    mapId: 0, wait: 'gameover', pending: { type: 'gameover', id: 9 },
  }), RangeError);
  assert.throws(() => createTerminalReceipt({
    family: 'gameover', kind: 1, nativeState: 3, revision: 0, generation: 0,
    sessionToken: 0, request: 0, occurrence: 0, paintSerial: 0,
    mapId: 0, wait: 'gameover', pending: { type: 'gameover', id: 1 },
  }), TypeError);
});

test('GO display plans paint once; stale owner paints nothing', () => {
  const controller = createNativeGameOver({ kind: 1, rec0MaxFrames: 36 });
  const renderer = stubRenderer();
  const rem0 = Array.from({ length: 8 }, stubImage);
  const assets = { rem0, rem1: null, rem2: null, rec0: rem0, 'rec1-rem1': null, 'rec1-rem2': null };
  let painted = 0;
  for (let i = 0; i < 50; i++) {
    const result = controller.step(`host-${i}`);
    if (result.completed) break;
    if (!result.drew) continue;
    const plan = gameOverPlan(result.display, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
    assert.equal(paintGameOverPlanGuarded(renderer, assets, plan, controller.state), 'painted');
    painted += 1;
  }
  assert.ok(painted > 0);
  controller.destroy();
  const stale = gameOverPlan(controller.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  // A destroyed owner never authorizes new display plans; guarded paint
  // against a moved-on current owner stays stale.
  const other = createNativeGameOver({ kind: 1, rec0MaxFrames: 36 });
  assert.equal(paintGameOverPlanGuarded(renderer, assets, stale, other.state), 'stale');
});

test('credits terminal fade paints before completion; stale never completes', () => {
  const seen = [];
  const controller = createNativeCredits({ linked, onComplete: () => seen.push(true) });
  const renderer = stubRenderer();
  let terminal = null;
  for (let i = 0; i < 20000 && !terminal; i++) {
    if (controller.state.phase === 1 && controller.state.y === 200) controller.pressKey();
    const result = controller.step(`host-${i}`);
    if (!result.drew) continue;
    const plan = creditsPlan(result.next, {
      roll: controller.rollText,
      end: controller.endText,
    });
    assert.equal(paintCreditsPlanGuarded(renderer, {}, plan, controller.state), 'painted');
    if (result.pendingComplete) terminal = result.next;
  }
  assert.ok(terminal, 'terminal fade reached');
  assert.deepEqual(seen, []);
  const done = controller.confirmCreditsPainted(terminal);
  assert.equal(done.completed, true);
  assert.deepEqual(seen, [true]);
  // Second confirm never re-emits.
  assert.equal(controller.confirmCreditsPainted(terminal).completed, false);
});

test('network return-main consumes exact selection3/BGM8 once', () => {
  const controller = createNativeNetworkMenu({});
  const first = controller.pressKey('ok');
  assert.equal(first.next.netState, 1);
  const no = controller.pressKey('right');
  assert.equal(no.next.sel, 1);
  const back = controller.pressKey('ok');
  assert.equal(back.intent.type, 'return-main');
  assert.equal(isNetworkReturnMain(back.intent), true);
  assert.equal(isNetworkReturnMain({ type: 'return-main', selection: 4, restoreBgm: 8 }), false);
  controller.invalidate();
});

test('staged terminal commit preserves visible canvas on a late throw', () => {
  // Visible canvas holds the previous complete frame (marker 7).
  const visibleCalls = [];
  const visible = {
    ctx: {
      globalAlpha: 1,
      drawImage: () => { visibleCalls.push('blit'); },
      fillRect: () => { visibleCalls.push('visible-write'); },
    },
    font: null,
  };
  // No document in Node: staging cannot allocate an offscreen canvas, so
  // the helper must refuse without touching the visible canvas.
  const out = stageAndCommitTerminalPlan(visible, {}, {}, () => 'painted', () => true);
  assert.equal(out, 'failed');
  assert.deepEqual(visibleCalls, []);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/p2b-runtime-dedup.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("p2b-runtime-dedup", async () => {
/**
 * Phase 2B Cross-Pack Runtime Deduplication parity & False-Friend (`FF-01..11`)
 * guardrail test suite (`E10` Phases 2–3: `DUP-02b`, `DUP-04`, `DUP-05`,
 * `DUP-07`, `DUP-08`, `DUP-09`, `DUP-10`, `DUP-13`, `DUP-15`, `DUP-19`).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function makeRawFttContainer(childrenPayloads, { withChecksum = false, tamperChecksum = false } = {}) {
  const chunks = [];
  const offsets = [];
  let rel = 0;
  for (const payload of childrenPayloads) {
    offsets.push(rel);
    const hdr = new Uint8Array(12);
    const dv = new DataView(hdr.buffer);
    hdr[0] = 1; // TAG_FILE
    hdr[1] = 0;
    dv.setUint16(2, 0, true);
    const lo = ((payload.length << 8) | FTT_CODEC_RAW | (withChecksum ? FTT_CHECKSUM_BIT : 0)) >>> 0;
    dv.setUint32(4, lo, true);
    dv.setUint32(8, payload.length, true);
    const tail = withChecksum ? new Uint8Array(4) : new Uint8Array(0);
    if (withChecksum) {
      const sum = foldChecksum(payload, payload.length);
      new DataView(tail.buffer).setUint32(0, tamperChecksum ? ((sum ^ 1) >>> 0) : sum, true);
    }
    const piece = new Uint8Array(12 + payload.length + tail.length);
    piece.set(hdr, 0);
    piece.set(payload, 12);
    piece.set(tail, 12 + payload.length);
    chunks.push(piece);
    rel += piece.length;
  }
  const dirLen = 4 + chunks.length * 4;
  const total = 12 + dirLen + rel;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, FTT_MAGIC, true);
  dv.setUint32(4, 1, true);
  dv.setUint32(8, total, true);
  out[12] = 0; // TAG_DIR
  out[13] = 0;
  dv.setUint16(14, chunks.length, true);
  offsets.forEach((off, i) => dv.setUint32(16 + i * 4, off, true));
  let cur = 12 + dirLen;
  for (const c of chunks) {
    out.set(c, cur);
    cur += c.length;
  }
  return out;
}

function makeSoftwareCtx(w, h) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 3; i < px.length; i += 4) px[i] = 255;
  const calls = [];
  const ctx = {
    canvas: { width: w, height: h },
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000000',
    save() { calls.push(['save']); },
    restore() { calls.push(['restore']); },
    translate(x, y) { calls.push(['translate', x, y]); },
    scale(x, y) { calls.push(['scale', x, y]); },
    beginPath() { calls.push(['beginPath']); },
    closePath() { calls.push(['closePath']); },
    arc(...args) { calls.push(['arc', ...args]); },
    fill(...args) { calls.push(['fill', ...args]); },
    rect(x, y, rw, rh) { calls.push(['rect', x, y, rw, rh]); },
    clip() { calls.push(['clip']); },
    drawImage(...args) { calls.push(['drawImage', ...args]); },
    fillRect(x, y, rw, rh) {
      calls.push(['fillRect', x, y, rw, rh, ctx.fillStyle, ctx.globalAlpha]);
      const m = /^#([0-9a-f]{6})$/i.exec(ctx.fillStyle);
      const r = m ? parseInt(m[1].slice(0, 2), 16) : 0;
      const g = m ? parseInt(m[1].slice(2, 4), 16) : 0;
      const b = m ? parseInt(m[1].slice(4, 6), 16) : 0;
      const x0 = Math.max(0, Math.floor(x));
      const y0 = Math.max(0, Math.floor(y));
      const x1 = Math.min(w, Math.floor(x + rw));
      const y1 = Math.min(h, Math.floor(y + rh));
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = x0; xx < x1; xx += 1) {
          const i = (yy * w + xx) * 4;
          px[i] = r;
          px[i + 1] = g;
          px[i + 2] = b;
          px[i + 3] = 255;
        }
      }
    },
    getImageData(x, y, rw, rh) {
      const data = new Uint8ClampedArray(rw * rh * 4);
      for (let yy = 0; yy < rh; yy += 1) {
        const srcOff = ((y + yy) * w + x) * 4;
        data.set(px.subarray(srcOff, srcOff + rw * 4), yy * rw * 4);
      }
      return { width: rw, height: rh, data };
    },
    putImageData(img, x, y) {
      for (let yy = 0; yy < img.height; yy += 1) {
        const dstOff = ((y + yy) * w + x) * 4;
        px.set(img.data.subarray(yy * img.width * 4, (yy + 1) * img.width * 4), dstOff);
      }
    },
    px,
    calls,
  };
  return ctx;
}

/* ----------------------------------------------------------- DUP-02b / 04 */

test('DUP-02b: ftt-container parses containers, XOR-fold checksums, image indexes, and RGB565/RGBA/alpha pixels', () => {
  const payload = new TextEncoder().encode('GrayCity-FTT-0123456789');
  assert.equal(foldChecksum(new Uint8Array(0), 0), FTT_CHECKSUM_XOR);

  const valid = makeRawFttContainer([payload], { withChecksum: true });
  const parsed = parseFttContainer(valid, { name: 'unit.ftt' });
  assert.equal(parsed.entries.length, 1);
  const dec = extractFttChild(valid, parsed, 0, { name: 'unit.ftt' });
  assert.deepEqual(dec.checksum, { present: true, valid: true });
  assert.deepEqual(dec.data, payload);

  const tampered = makeRawFttContainer([payload], { withChecksum: true, tamperChecksum: true });
  const parsedBad = parseFttContainer(tampered, { name: 'tampered.ftt' });
  assert.throws(
    () => decodeFttEntry(tampered, parsedBad.entries[0], { name: 'tampered.ftt' }),
    (err) => err instanceof PackError && err.code === 'FTT_ERROR' && /checksum/.test(err.message),
  );

  // LZMA 0/0/0 engine lock must refuse non-zero lc/lp/pb
  assert.throws(() => decodeFttLzma(new Uint8Array(4), 4, 3, 0, 2), (e) => e instanceof PackError && e.code === 'LZMA_ERROR');

  // Image mappings + infos + pixel splitting + magenta key + alpha plane
  const mBuf = new Uint8Array(16);
  const mdv = new DataView(mBuf.buffer);
  mdv.setUint32(0, 1, true); // count = 1 set
  mBuf[4] = 1; // flag8
  mdv.setUint16(6, 1, true); // mapCount = 1
  mdv.setUint16(8, 0, true); // array1[0] = 0
  mdv.setUint16(10, 0, true); // array2[0] = 0
  const mappings = parseImageMappings(mBuf);
  assert.deepEqual(setPixelSource(mappings, 0), { file: 'image00.png', sub: 0 });

  const infoBuf = new Uint8Array(16 + 12);
  const idv = new DataView(infoBuf.buffer);
  idv.setUint32(4, 0, true); // set index 0
  idv.setUint32(8, 0, true); // countC = 0 atlases
  idv.setUint16(12, 1, true); // countA = 1 image
  idv.setUint16(14, 0, true); // countB = 0 palettes
  idv.setUint32(16, FTT_PXFMT_RGB565 | FTT_IMGFLAG_TRANSPARENT, true);
  idv.setUint16(20, 2, true); // w = 2
  idv.setUint16(22, 1, true); // h = 1
  idv.setUint32(24, FTT_NO_ATLAS, true);
  const { sets } = parseImageInfos(infoBuf, 1);
  const split = splitSetPixels(sets[0], 4);
  assert.equal(split.placements.length, 1);
  assert.equal(split.padBytes, 0);

  const px565 = new Uint8Array([FTT_MAGENTA_565 & 0xff, FTT_MAGENTA_565 >> 8, 0x1f, 0x00]);
  const decoded565 = decodeImageRgba(sets[0].images[0], px565);
  assert.deepEqual([...decoded565.rgba], [255, 0, 255, 0, 0, 0, 255, 255]);

  const alphaImg = { w: 1, h: 1, format: FTT_PXFMT_RGB565, flags: FTT_PXFMT_RGB565 | FTT_IMGFLAG_ALPHA_PLANE };
  const decodedAlpha = decodeImageRgba(alphaImg, new Uint8Array([0xff, 0xff, 0x40]));
  assert.deepEqual([...decodedAlpha.rgba], [255, 255, 255, 0x40]);

  const rgbaImg = { w: 1, h: 1, format: FTT_PXFMT_RGBA, flags: FTT_PXFMT_RGBA };
  assert.deepEqual([...decodeImageRgba(rgbaImg, new Uint8Array([1, 2, 3, 4])).rgba], [1, 2, 3, 4]);

  // Real Pack 5 & Pack 6 staged image.png containers parse identically via unified parser
  for (const rel of ['public/assets5/containers/image.png', 'public/assets6/containers/image.png']) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const bytes = new Uint8Array(fs.readFileSync(abs));
    const p = parseFttContainer(bytes, { name: rel });
    const m = parseImageMappings(extractFttChild(bytes, p, 0, { name: rel }).data);
    const { sets: realSets } = parseImageInfos(extractFttChild(bytes, p, 1, { name: rel }).data, m.count);
    assert.equal(realSets.length, m.count);
    assert.ok(realSets.length > 500);
  }
});

test('DUP-04: ftt-asset-loader deduplicates concurrent container fetches for BOTH Pack 5 and Pack 6 and evicts LRU', async () => {
  const mBuf = new Uint8Array(16);
  const mdv = new DataView(mBuf.buffer);
  mdv.setUint32(0, 1, true);
  mdv.setUint16(6, 1, true);
  const infoBuf = new Uint8Array(16 + 12);
  const idv = new DataView(infoBuf.buffer);
  idv.setUint16(12, 1, true);
  idv.setUint32(16, FTT_PXFMT_RGBA, true);
  idv.setUint16(20, 1, true);
  idv.setUint16(22, 1, true);
  idv.setUint32(24, FTT_NO_ATLAS, true);
  const indexContainer = makeRawFttContainer([mBuf, infoBuf]);
  const pixelContainer = makeRawFttContainer([new Uint8Array([10, 20, 30, 255])]);

  for (const [factory, expectedCode, manifestKind] of [
    [createRop5AssetLoader, 'rop5-asset-missing', 'rop5.manifest'],
    [createRop6AssetLoader, 'rop6-asset-missing', 'rop6.manifest'],
    [(o) => createFttAssetLoader({ ...o, manifestKind: 'test.manifest' }), 'ftt-asset-missing', 'test.manifest'],
  ]) {
    let containerFetches = 0;
    const loader = factory({
      manifest: {
        kind: manifestKind,
        delivery: { hotSets: [], containerDir: 'containers/' },
        files: {
          'containers/image.png': { bytes: indexContainer.length },
          'containers/image00.png': { bytes: pixelContainer.length },
        },
        refused: [],
      },
      fetchBytes: async (rel) => {
        if (rel === 'containers/image.png') return indexContainer;
        if (rel === 'containers/image00.png') {
          containerFetches += 1;
          await new Promise((r) => setTimeout(r, 5));
          return pixelContainer;
        }
        throw new Error(`unexpected ${rel}`);
      },
      decodedBudgetBytes: 1,
    });
    const [a, b] = await Promise.all([loader.loadImage(0, 0), loader.loadImage(0, 0)]);
    assert.equal(containerFetches, 1, 'concurrent loads must deduplicate container fetch');
    assert.deepEqual([...a.rgba], [10, 20, 30, 255]);
    assert.deepEqual([...b.rgba], [10, 20, 30, 255]);
    await assert.rejects(() => loader.loadImage(999, 0), (err) => err instanceof PackError && err.code === expectedCode);
  }
});

/* ----------------------------------------------------------------- DUP-05 */

test('DUP-05: cfl-draw preserves stack vs single clip modes and blit geometry', () => {
  const stackClip = createClipController({ mode: 'stack' });
  stackClip.setViewBox(cflBox(0, 0, 100, 100));
  stackClip.push(cflBox(10, 10, 50, 50));
  stackClip.push(cflBox(20, 20, 100, 100));
  assert.equal(stackClip.state.stack.length, 2);
  assert.equal(stackClip.test(cflBox(25, 25, 10, 10)), true);
  assert.equal(stackClip.test(cflBox(12, 12, 5, 5)), false);
  stackClip.pop();
  assert.equal(stackClip.state.stack.length, 1);
  assert.equal(stackClip.test(cflBox(12, 12, 5, 5)), true);

  let singleClip = freshCflClipState('single');
  singleClip = pushCflClip(singleClip, cflBox(10, 10, 50, 50));
  singleClip = pushCflClip(singleClip, cflBox(20, 20, 10, 10));
  assert.deepEqual(singleClip.clipBox, { x: 20, y: 20, w: 10, h: 10 });
  singleClip = popCflClip(singleClip);
  assert.equal(singleClip.clipBox, null);

  assert.equal(alignCflX(CFL_ALIGN_HCENTRE, 100, 20), 90);
  assert.equal(alignCflX(CFL_ALIGN_HRIGHT, 100, 20), 80);
  assert.equal(alignCflY(CFL_ALIGN_VBOTTOM, 100, 20), 80);
  assert.equal(scaleCflSize(40, 0x100, 50), 20);
  assert.equal(scaleCflSize(40, 0, 50), 40);
  assert.deepEqual(flipCflPivot(10, 20, 30, 40), { x: 25, y: 40 });
  assert.deepEqual(
    clampCflSrc(20, 20, -2, 0, 10, 10, 5, 6, null),
    { sx: 0, sy: 0, sw: 8, sh: 10, dx: 7, dy: 6 },
  );

  const tiles = describeCflTile(cflBox(0, 0, 30, 10), 20, 10, null);
  assert.equal(tiles.length, 2);
  assert.deepEqual(tiles[1], { dx: 20, dy: 0, sx: 0, sy: 0, sw: 10, sh: 10 });

  const plan = describeCflBlit({
    imgW: 16,
    imgH: 16,
    sx: 0,
    sy: 0,
    sw: 16,
    sh: 16,
    dx: 10,
    dy: 20,
    align: CFL_ALIGN_HCENTRE,
    premultiplied: true,
    fx: { flags: 0, scaleX: 100, scaleY: 100, alpha: 50 },
  });
  assert.equal(plan.skipped, null);
  assert.deepEqual(plan.draw.blend, CFL_BLEND_DEFAULT);
  assert.deepEqual(
    describeCflBlit({ imgW: 16, imgH: 16, sx: 0, sy: 0, sw: 16, sh: 16, dx: 0, dy: 0 }).draw.blend,
    CFL_BLEND_TEXTURED,
  );
  const ctx = makeSoftwareCtx(32, 32);
  assert.equal(paintCflBlit(ctx, plan, { width: 16, height: 16 }), 1);
  assert.ok(ctx.calls.some((c) => c[0] === 'drawImage'));
});

/* ----------------------------------------------------------------- DUP-07 */

test('DUP-07: cfl-script framing/walk/UTF-8 works and enforces Pack 5 vs Pack 6 version/cookie split', () => {
  const textBank = new Uint8Array([0x68, 0x69, 0x00]); // "hi\0"
  assert.deepEqual(resolveStrictUtf8Text(textBank, 0, 0), { text: 'hi', bytes: 2 });
  assert.equal(resolveStrictUtf8Text(new Uint8Array([0xff, 0x00]), 0, 0).error.kind, 'text-utf8');

  // Build minimal valid 1-command stream: op=1 (block marker), fwd=4, bwd=0, id=42
  const cmdBuf = new Uint8Array(12);
  const cdv = new DataView(cmdBuf.buffer);
  cdv.setUint16(0, 1, true);
  cmdBuf[2] = 4; // fwd
  cmdBuf[3] = 0; // bwd
  cdv.setUint32(8, 42, true); // block id
  const walked = walkCflCommands(cmdBuf, { bank: 12, count: 1, maxOp: 10 });
  assert.equal(walked.blocks.length, 1);
  assert.equal(walked.blocks[0].id, 42);
  assert.equal(walked.blocks[0].commands[0].op, 1);

  // Minimal 1-chunk script container (chunk 0 = 4-byte raw info chunk)
  const mkScript = (version, cookie) => {
    const b = new Uint8Array(16 + 16 + 12);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, 0, true); // magic = 0
    dv.setUint32(4, version, true);
    dv.setUint32(8, b.length, true);
    dv.setUint32(12, 1, true); // count = 1
    dv.setUint32(16, 32, true); // chunk 0 fileOff
    dv.setUint32(20, cookie, true);
    dv.setUint32(24, 0, true); // hdrA
    dv.setUint32(28, 0, true); // hdrB
    dv.setUint32(32, 0, true); // flag = 0 (raw)
    dv.setUint32(36, 4, true); // dstLen = 4
    dv.setUint32(40, 1, true); // info payload
    return b;
  };
  const p5Bytes = mkScript(0x05000001, 0x70d22702);
  const p6Bytes = mkScript(0x01000001, 0x55900a02);
  assert.equal(parseRoP5ScriptFile(p5Bytes).count, 1);
  assert.equal(parseRoP6ScriptFile(p6Bytes).count, 1);
  assert.throws(() => parseRoP5ScriptFile(p6Bytes), (e) => e instanceof PackError && e.code === 'ROP5_SCRIPT');
  assert.throws(() => parseRoP6ScriptFile(p5Bytes), (e) => e instanceof PackError && e.code === 'ROP6_SCRIPT');
  assert.equal(parseCflScriptFile(p6Bytes, { version: 0x01000001, chunkCookie: 0x55900a02 }).count, 1);
});

/* ----------------------------------------------------------- DUP-07/08/09 */

test('DUP-07 & DUP-08: alpha-domains and HSB565 parameterize Pack 2/3/4 domains cleanly', () => {
  assert.equal(ALPHA_DOMAINS.pct.max, 100);
  assert.equal(ALPHA_DOMAINS.byte.max, 255);
  assert.equal(assertAlphaPct(80), 0.8);
  assert.equal(assertAlpha255(255), 1);
  assert.equal(alphaFraction({ backdropAlphaPct: 50 }), 0.5);
  assert.equal(alphaFraction({ alpha255: 128 }), 128 / 255);
  assert.throws(() => assertAlphaPct(0xff), RangeError);
  assert.throws(() => alphaFraction({ alpha: 50 }), RangeError);
  assert.equal(pctToAlpha255(0xff), 138);
  assert.equal(signedPctToAlpha255(0x3c), 153);

  // HSB565 key separation: key 0 (Pack 3) vs key 0xf81f (Pack 4)
  assert.equal(changeHsb565(0x0000, 0, 0, 50, 0), 0x0000);
  assert.notEqual(changeHsb565(0x0000, 0, 0, 50, 0xf81f), 0x0000);
  assert.equal(changeHsb565(0xf81f, 0, 0, -50, 0xf81f), 0xf81f);
  assert.notEqual(changeHsb565(0xf81f, 0, 0, -50, 0), 0xf81f);
  const pal = Uint16Array.from([0x0000, 0xf81f, 0xffff]);
  const copy = changeHsbPalette565(pal, 0, 0, 0, 0xf81f);
  assert.notEqual(copy, pal);
  assert.deepEqual([...copy], [...pal]);
});

test('DUP-09: hnf-font decodes headers, swaps (right,left) rows, validates payloads and detects desync', () => {
  const hdr = decodeHnfHeader('48 4e 46 00 10 0b 08 04 04');
  assert.deepEqual(hdr, { magic: 'HNF', variant: 0, width: 16, height: 11, extra: [8, 4, 4] });
  assert.throws(() => decodeHnfHeader('00 00 00'), /bad magic/);

  const raw = Uint8Array.from([0x12, 0x34, 0xab, 0xcd]);
  const swapped = normalizeHfkRows(raw);
  assert.deepEqual([...swapped], [0x34, 0x12, 0xcd, 0xab]);
  assert.deepEqual([...normalizeHfkRows(swapped)], [...raw]);
  assert.throws(() => normalizeHfkRows(new Uint8Array([1, 2, 3])), RangeError);

  const audit = parseHnfAuditTables({
    tables: {
      't/HFE': { header: '48 4e 46 00 08 0b' },
      't/HFK': { header: '48 4e 46 00 10 0b 08 04 04' },
    },
  });
  assert.equal(audit.ascii.geometry.width, 8);
  assert.equal(audit.korean.geometry.width, 16);

  const payload = {
    schemaVersion: 1,
    pack: 3,
    asciiBytes: new Array(1045).fill(0),
    koreanBytes: new Array(2350 * HFK_CELL_BYTES).fill(7),
    unicodeKeys: new Array(2350).fill('가'),
  };
  assert.equal(isHnfGlyphPayload(payload, { expectedPack: 3 }), true);
  assert.equal(isHnfFontRenderable(payload, 3), true);
  assert.equal(isHnfFontRenderable(payload, 2), false);
  const cell = cp949PayloadGlyphBytes(payload, 0xb0, 0xa1, { ksIndexForPair: () => 0, expectedPack: 3 });
  assert.equal(cell.char, '가');
  assert.equal(cell.bytes.length, 22);
  payload.unicodeKeys[0] = '나';
  assert.throws(() => cp949PayloadGlyphBytes(payload, 0xb0, 0xa1, { ksIndexForPair: () => 0, expectedPack: 3 }), /desync/);
});

/* ----------------------------------------------------------------- DUP-10 */

test('DUP-10: cp949, anchors, and catalog-csv round-trip and match native edge cases', () => {
  const sample = '검은방 Hello 123';
  const enc = encodeCp949(sample);
  assert.equal(decodeCp949(enc), sample);
  assert.equal(decodeCp949Lossy(enc), sample);
  const nulled = new Uint8Array(enc.length + 1);
  nulled.set(enc, 0);
  assert.equal(isCp949NulTerminated(nulled), true);
  assert.equal(isCp949NulTerminated(enc), false);
  assert.throws(() => encodeCp949('😀'), RangeError);
  assert.deepEqual([...encodeCp949('A😀', { fallbackByte: 0x3f })], [0x41, 0x3f]);
  const scopedEnc = createCp949EncoderFromCodes([0xb0a1]);
  assert.deepEqual([...scopedEnc('가나')], [0xb0, 0xa1, 0x3f]);

  assert.deepEqual(applyAnchor(100, 100, 20, 10, ANCHOR_TOP_LEFT), [100, 100]);
  assert.deepEqual(applyAnchor(100, 100, 20, 10, ANCHOR_CENTER), [90, 95]);
  assert.deepEqual(applyAnchor(100, 100, 20, 10, ANCHOR_BOTTOM_CENTER), [90, 90]);
  assert.equal(scaledExtent(33, 50), 16);
  assert.deepEqual(wideFootprint({ w: 20, h: 10, angle: 90 }), { footW: 10, footH: 20, transposed: true });
  assert.deepEqual(wideCenteredBox(100, 50, { w: 20, h: 10, angle: 90 }), rop4WideBox(100, 50, { w: 20, h: 10, angle: 90 }));

  // CSV row body: [fixed=0xff (-1)][str len=2, "hi"][reserved=0x00]
  const rows = parseCsvGroupRows(
    [{ index: 0, size: 5, hex: 'ff02686900' }],
    [1, 1, 1],
    { groupName: 'test', expectedCount: 1, declaredByteLength: 7 },
  );
  assert.equal(csvGetByte(rows[0], 2), -1);
  assert.equal(csvGetText(rows[0], 3, 0), 'hi');
  const content = indexCatalogContent({
    items: [{ id: 1, mix: [0, -1], disAsm: 0 }],
    recipes: [{ id: 0, in0: 1, in1: 2, result0: 3, result1: -1 }],
    disassembly: [{ id: 0, parentItem: 1, outputs: [4, -1] }],
    keywords: [{ id: 10, category: 0 }, { id: 11, category: 1 }],
    profiles: [{ id: 0, char: 2 }],
  });
  assert.deepEqual(enabledKeywordIds(content, 0), [10]);
  assert.deepEqual(enabledProfileIds(content, 2), [0]);
  assert.deepEqual(mixCandidates(content, 1), [{ recipeId: 0, partner: 2, results: [3] }]);
  assert.deepEqual(disassemblyOutputs(content, 1).outputs, [4]);
  assert.equal(keywordsByCategory(content).size, 2);
});

/* ----------------------------------------------------------------- DUP-13 */

test('DUP-13: raster565 primitives execute bit-exact 565 surface operations & wide-part blits', () => {
  assert.equal(EFFECT_WIDE_BLEND_NAMES[17], 'invert');
  assert.equal(effectBlendTableValue(17, 10, 0, 32), 21);
  assert.deepEqual(resolveWidePartMirror(0x10, 90), [false, true]);
  assert.deepEqual(resolveWidePartMirror(8, 270), [false, false]);
  const promoted = applyObjectEffect({ op: 'drawImage', mode: 0x10, width: 10, height: 12 }, { blend: 17, alpha255: 255 });
  assert.equal(promoted.op, 'drawEffect');
  assert.equal(promoted.scale, 17);

  const fb = createArrayFb565(16, 16);
  assert.equal(fillOpaque565(fb, 0, 0, 16, 16, pack565(0x804020)), 'exact');
  assert.equal(fillAlphaPct565(fb, 2, 2, 4, 4, 50, 0xffffff), 'exact');
  assert.equal(fillAlphaByte565(fb, 6, 6, 4, 4, 128, 0x00ff00), 'exact');
  assert.equal(fillBlend565(fb, 0, 0, 8, 8, 3, 255, 0x808080, { mode5Divisor: 31, zeroAlphaNoop: true }), 'exact');
  assert.equal(drawLine565(fb, 0, 0, 15, 15, 0xffff), 'exact');
  assert.equal(drawRect565(fb, 1, 1, 6, 6, 0xf800), 'exact');
  assert.equal(fillRoundRect565(fb, 2, 2, 10, 10, 2, 50, 0x0000ff, pack565(0x0000ff), (s, d, m, a) => procPixelBlending565(s, d, m, a, { mode5Divisor: 32 })), 'exact');
  assert.equal(drawRoundLineRect565(fb, 1, 1, 8, 8, 0xffffff, 0x000000, 100), 'exact');
  assert.equal(prodLcdMosaic565(fb, 0, 0, 16, 16, 4, () => 0), 'exact');

  const ctx = makeSoftwareCtx(8, 8);
  const img = { width: 4, height: 4, px: new Uint8ClampedArray(4 * 4 * 4).fill(255) };
  const wp = paintWidePartOp(ctx, { op: 'drawEffect', child: 0, left: 2, top: 2, boxW: 4, boxH: 4, mode: 0x10, scale: 16, alpha255: 255, angle: 0 }, img);
  assert.equal(wp.pixels, 16);
  const bg = paintRoomBackground(ctx, img, { left: 0, top: 0, clip: [0, 0, 4, 4], blend: 17, alpha255: 255 });
  assert.equal(bg.background, 'effect');
  assert.equal(paintMaskShape(ctx, { cx: 4, cy: 4, shape: 0, radius: 3 }, 8, 8).mask, 'circle');
});

/* ----------------------------------------------------------------- DUP-19 */

test('DUP-19 & shell contract: dialogue-pager, frame-clock early-admit, and surface-contract parity', () => {
  const layout2 = layoutRoP2Text('첫째줄;둘째줄;셋째줄;넷째줄', { width: 200, maxLines: 2 });
  const resplit = splitLayoutPages(layout2, 3);
  assert.deepEqual(resplit, splitRoP2Pages(layout2, 3));
  assert.deepEqual(rope2DialoguePage(layout2, 1), selectDialoguePage(layout2, 1));
  assert.equal(rope2PageGlyphCount(layout2.pages[0]), pageGlyphCount(layout2.pages[0]));
  assert.deepEqual(sliceRoP2PageForReveal(layout2.pages[0], 2), slicePageForReveal(layout2.pages[0], 2));

  const layout3 = layoutRoP3Text('가나다;라마바;사아자;차카타', { width: 200, maxLines: 2 });
  assert.deepEqual(rope3DialoguePage(layout3, 0), selectDialoguePage(layout3, 0));
  assert.equal(rop3PageGlyphCount(layout3.pages[0]), pageGlyphCount(layout3.pages[0]));
  assert.deepEqual(sliceRoP3PageForReveal(layout3.pages[0], 3), slicePageForReveal(layout3.pages[0], 3));

  const clock = makeFrameClock();
  assert.equal(clock.tickMs, DEFAULT_TICK_MS);
  assert.equal(clock.advance(41), 1, 'MIDAS early-admit (41 + 10 > 50) fires 1 frame');
  assert.equal(clock.carry, 0, 'early-admit leaves zero carry debt');
  assert.equal(clock.advance(40), 0, '40 + 10 == 50 does not early-admit');
  assert.equal(clock.carry, 40);

  const published = {};
  const pub = makePublisher({ publish: (k, v) => { published[k] = v; } });
  pub('k', 42);
  assert.equal(published.k, '42');
  assert.equal(callSeam({ ping: (x) => x + 1 }, 'ping', 4), 5);
  assert.equal(callSeam({}, 'missing'), null);
  assert.equal(clientPointer({ mapper: { toLogical: (x, y) => ({ x: x / 2, y: y / 2 }) } }, (x, y) => x + y)(10, 20), 15);
  assert.ok(jsonCap({ a: 'x'.repeat(1000) }, 20).endsWith('…'));
  assert.equal(bankText({ textBanks: { b: { entries: ['ok'] } } }, 'b', 0), 'ok');
  const dummyAdapter = Object.fromEntries(SURFACE_ADAPTER_LIFECYCLE.map((m) => [m, () => {}]));
  assert.equal(validateSurfaceAdapter(dummyAdapter), true);
});

/* --------------------------------------------- FF-01..11 Preservation Gate */

test('FF-01..FF-11: every False-Friend divergence remains strictly preserved', () => {
  // FF-07: Pack 2 360-cell HFK vs Pack 3 582-cell HFK + ROP3_G4
  assert.equal(ROP2_HFK_BANKS.initial.cells + ROP2_HFK_BANKS.vowel.cells + ROP2_HFK_BANKS.final.cells, 360);
  assert.equal(ROP3_HFK_BANKS.initial.cells + ROP3_HFK_BANKS.vowel.cells + ROP3_HFK_BANKS.final.cells, 582);
  assert.equal(ROP3_G4.length, 20);

  // FF-08: Mode 5 divisor 32 (Pack 2) vs 31 (Packs 3 & 4)
  assert.equal(blendTableValue565(5, 12, 10, { mode5Divisor: 32 }), 15);
  assert.equal(blendTableValue565(5, 12, 10, { mode5Divisor: 31 }), 16);
  assert.equal(P3.rop3BlendTableValue(5, 12, 10), 16);
  assert.equal(P4.rop4BlendTableValue(5, 12, 10), 16);

  // FF-08: Alpha-0 in blending fill — Pack 2 mutates (opaque), Packs 3 & 4 no-op
  const fb2 = P2.rop2ArrayFb565(2, 2);
  const fb3 = P3.rop3ArrayFb565(2, 2);
  const fb4 = P4.rop4ArrayFb565(2, 2);
  fb2.data.fill(0x7bef);
  fb3.data.fill(0x7bef);
  fb4.data.fill(0x7bef);
  assert.equal(P2.dmFillRectBlendingAlphaRGB(fb2, 0, 0, 2, 2, 0, 0, 0xffffff), 'exact');
  assert.equal(P3.dmFillRectBlendingAlphaRGB3(fb3, 0, 0, 2, 2, 0, 0, 0xffffff), 'none');
  assert.equal(P4.rop4FillRectBlendingAlpha(fb4, 0, 0, 2, 2, 0, 0x00ffffff), 'none');
  assert.notEqual(fb2.data[0], 0x7bef, 'Pack 2 alpha-0 still blends');
  assert.equal(fb3.data[0], 0x7bef, 'Pack 3 alpha-0 is a no-op');
  assert.equal(fb4.data[0], 0x7bef, 'Pack 4 alpha-0 is a no-op');

  // FF-08: Pack 2/3 percent wrapping vs Pack 4 ARGB byte alpha
  const fb2a = P2.rop2ArrayFb565(1, 1);
  const fb4a = P4.rop4ArrayFb565(1, 1);
  P2.dmFillRectAlphaRGB(fb2a, 0, 0, 1, 1, 0xff, 0xffffff);
  P4.rop4FillRectAlpha(fb4a, 0, 0, 1, 1, 0xffffffff);
  assert.notEqual(fb2a.data[0], 0xffff, 'Pack 2 pct=0xff wraps to alpha 138');
  assert.equal(fb4a.data[0], 0xffff, 'Pack 4 argb alpha=0xff is opaque');
  assert.equal(P3.ROP3_LEAF565.alphaRevision, true);

  // FF-09: Pack 5 sprite actionId = u16@4 vs Pack 6 sprite actionId = u16@2
  // Minimal 28-byte sprite set header + 1 sprite data header (8 bytes, cutCount=0, extA=0, extB=0)
  const sprBytes = new Uint8Array(28 + 8);
  const sdv = new DataView(sprBytes.buffer);
  sdv.setUint32(0, 0, true); // setNo
  sdv.setUint32(4, 0, true); // imageSetNo
  sdv.setUint16(0x12, 0, true); // frameCount = 0
  sdv.setUint16(0x14, 1, true); // dataCount = 1
  sdv.setUint16(0x16, 0, true); // areaCount = 0
  sdv.setUint32(0x18, 0, true); // linkCount = 0
  sdv.setUint16(28 + 2, 0x0022, true); // Pack 6 actionId
  sdv.setUint16(28 + 4, 0x0055, true); // Pack 5 actionId
  const s5 = parseRoP5SpriteSet(sprBytes, 0);
  const s6 = parseRoP6SpriteSet(sprBytes, 0);
  assert.equal(s5.spriteDatas[0].actionId, 0x0055, 'FF-09 Pack 5 actionId must be u16@4');
  assert.equal(s6.spriteDatas[0].actionId, 0x0022, 'FF-09 Pack 6 actionId must be u16@2');

  // FF-01..FF-06, FF-10, FF-11: Pack-specific modules remain distinct and intact
  for (const distinct of [
    'src/packs/rop4/domain/rng.js',
    'src/packs/rop6/core/offline-server.js',
    'src/packs/rop2/domain/minigames/ana.js',
    'src/packs/rop2/domain/minigames/digi.js',
    'src/packs/rop1/domain/minigames/puzzle.js',
    'src/packs/rop2/domain/minigames/puzzle.js',
    'src/packs/rop3/domain/minigames/native.js',
    'src/packs/rop2/domain/minigames/touch.js',
    'src/packs/rop3/application/minigames/touch.js',
    'src/packs/rop3/presentation/ui/offline-service.js',
    'src/packs/rop4/presentation/ui/offline-service.js',
    'src/platform/classic/font.js',
    'src/packs/rop4/presentation/render/font.js',
    'src/packs/rop5/core/save-archive.js',
    'src/packs/rop6/core/save-archive.js',
    'src/packs/rop5/ui/input.js',
    'src/packs/rop6/ui/input.js',
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, distinct)), true, `False-Friend module must remain distinct: ${distinct}`);
  }
});

/* ------------------------------------------- Architecture & Shim Guardrail */

test('architecture: deleted Phase 2B duplicates stay absent and zero cross-pack edges remain', () => {
  for (const gone of [
    'src/render/rop5/ftt.js',
    'src/render/rop6/ftt.js',
    'src/render/rop5/draw.js',
    'src/render/rop6/draw.js',
    'src/render/rop2/alpha-domains.js',
    'src/render/rop3/alpha-domains.js',
    'src/render/rop4/hsb565.js',
    'src/resources/rop4/cp949enc.js',
    'src/ui/rop2/host/contract.js',
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, gone)), false, `${gone} must remain deleted`);
  }

  const walk = (dir, out = []) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p, out);
      else if (ent.name.endsWith('.js')) out.push(p);
    }
    return out;
  };
  const packRe = /^src\/(?:packs|[^/]+)\/(rop[2-6])\//;
  const importRe = /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;
  const badCross = [];
  const badStar = [];
  for (const abs of walk(path.join(ROOT, 'src'))) {
    const rel = path.relative(ROOT, abs).replace(/\\/g, '/');
    const txt = fs.readFileSync(abs, 'utf8');
    if (/\bexport\s+\*\s+from\b/.test(txt)) badStar.push(rel);
    const pm = packRe.exec(rel);
    if (!pm) continue;
    let m;
    while ((m = importRe.exec(txt)) !== null) {
      const spec = m[1];
      if (!spec.startsWith('.')) continue;
      const target = path.relative(ROOT, path.resolve(path.dirname(abs), spec)).replace(/\\/g, '/');
      const tm = packRe.exec(target);
      if (tm && tm[1] !== pm[1]) badCross.push(`${rel} -> ${target}`);
    }
  }
  assert.deepEqual(badStar, [], 'zero export * shims allowed anywhere in src/');
  assert.deepEqual(badCross, [], 'zero cross-pack edges allowed anywhere in src/');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
