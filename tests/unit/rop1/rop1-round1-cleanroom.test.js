import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { NativeCursorInput, isRoomIdle, resolveSceneLayout } from '../../../src/game/player-actions.js';
import { ROP1_PACK } from '../../../src/game/registry.js';
import { getSwitchChar, setSwitchChar } from '../../../src/game/state.js';
import { GameSession } from '../../../src/game/vm.js';
import {
  STRICT_ORIGINAL_POLICY,
  createPatchPolicy,
  getActivePatchPolicy,
  setActivePatchPolicy,
} from '../../../src/packs/rop1/core/patches/policy.js';
import { Renderer, flashlightRadiusFor } from '../../../src/render/renderer.js';
import {
  STANDARD_BORDER,
  STANDARD_FILL_ALPHA,
  dialogueLayout,
  effectImagePlacement,
  overlayForSnapshot,
  portraitPlacement,
} from '../../../src/render/scene.js';
import { centerLineOffset } from '../../../src/render/text.js';
import { viewportGeometry } from '../../../src/render/viewport.js';
import { invertCountForSnapshot } from '../../../src/render/background.js';
import { groupChildren, loadManifest, singleImage } from '../../../src/resources/assets.js';
import { getCharacterProfile, getProfileName, loadCatalogs } from '../../../src/resources/catalogs.js';
import { directionParts, loadSprites, safeDirectionParts } from '../../../src/resources/sprites.js';
import { resolveInitialBg } from '../../../src/resources/maps.js';
import { ROP1_HUD_DESCRIPTOR } from '../../../src/render/native-hud.js';
import { describeCursor } from '../../../src/render/native-cursor.js';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const APP_SOURCE = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
const MAPS_JSON = JSON.parse(readFileSync(resolve(ROOT, 'public/assets/maps.json'), 'utf8'));
const MANIFEST = loadManifest(JSON.parse(readFileSync(resolve(ROOT, 'public/assets/manifest.json'), 'utf8')), { base: '/' });
const SPRITES_JSON = JSON.parse(readFileSync(resolve(ROOT, 'public/assets/sprites.json'), 'utf8'));
const SPRITES_MAP = loadSprites(SPRITES_JSON);
const CATALOGS = loadCatalogs(JSON.parse(readFileSync(resolve(ROOT, 'public/assets/catalogs.json'), 'utf8')));

const CHARACTER_DATA = Object.freeze({
  profileOfRow: (row) => getCharacterProfile(CATALOGS, row),
  profileName: (id) => getProfileName(CATALOGS, id),
});

function minimalMap(id, imageId = 0) {
  return {
    id,
    imageId,
    doors: [],
    sprites: [],
    zones: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] },
    strings: { entries: [] },
  };
}

function makeStubCtx(calls = []) {
  return {
    canvas: { width: 240, height: 400 },
    _fs: '#000',
    _ga: 1,
    set fillStyle(v) { this._fs = v; },
    get fillStyle() { return this._fs; },
    set globalAlpha(v) { this._ga = v; },
    get globalAlpha() { return this._ga; },
    set strokeStyle(v) { this._ss = v; },
    get strokeStyle() { return this._ss; },
    set lineWidth(v) { this._lw = v; },
    get lineWidth() { return this._lw; },
    set imageSmoothingEnabled(_v) {},
    save() { calls.push(['save']); },
    restore() { calls.push(['restore']); },
    beginPath() { calls.push(['beginPath']); },
    rect(x, y, w, h) { calls.push(['rect', x, y, w, h]); },
    clip() { calls.push(['clip']); },
    drawImage(_img, x, y) { calls.push(['drawImage', x, y]); },
    fillRect(x, y, w, h) { calls.push(['fillRect', this._fs, x, y, w, h]); },
    clearRect(x, y, w, h) { calls.push(['clearRect', x, y, w, h]); },
    strokeRect(x, y, w, h) { calls.push(['strokeRect', x, y, w, h]); },
  };
}

// ---- 1. audit-vm PG-01: _resetRetryCycle2 clears same-profile rows unconditionally ----

test('audit-vm PG-01: strict-original cycle-2 retry still clears stale same-profile rows for rows 12 and 21', () => {
  const fired = [];
  const strictPolicy = createPatchPolicy({ mode: 'strict-original', onPatchFired: (ev) => fired.push(ev) });
  const session = new GameSession({
    mapsJson: { maps: [minimalMap(19), minimalMap(16)] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
    characterData: CHARACTER_DATA,
    clearCount: 1,
    policy: strictPolicy,
  });
  session.loadMap(19);
  for (const [row, state] of [[0, 2], [11, 2], [12, 0], [21, 0], [22, 3]]) {
    setSwitchChar(session.game, row, state);
  }
  session.applyGameOverRetryReset();
  assert.equal(getSwitchChar(session.game, 12), 1, 'strict-original restores row 12');
  assert.equal(getSwitchChar(session.game, 11), 0, 'stale row 11 cleared via clearSameProfileRows(12)');
  assert.equal(getSwitchChar(session.game, 21), 1, 'strict-original restores row 21');
  assert.equal(getSwitchChar(session.game, 22), 0, 'stale row 22 cleared via clearSameProfileRows(21)');
  assert.equal(getSwitchChar(session.game, 0), 2, 'unrelated character row preserved');
  assert.equal(fired.some((ev) => ev.id === 'ROP1-B279'), false, 'ROP1-B279 does not fire in strict-original');
});

test('audit-vm PG-01: patched cycle-2 retry restores row 11, clears row 12/22, and emits ROP1-B279', () => {
  const fired = [];
  const patchedPolicy = createPatchPolicy({ mode: 'patched', onPatchFired: (ev) => fired.push(ev) });
  const session = new GameSession({
    mapsJson: { maps: [minimalMap(19), minimalMap(16)] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
    characterData: CHARACTER_DATA,
    clearCount: 1,
    policy: patchedPolicy,
  });
  session.loadMap(19);
  for (const [row, state] of [[0, 2], [12, 2], [22, 2]]) {
    setSwitchChar(session.game, row, state);
  }
  session.applyGameOverRetryReset();
  assert.equal(getSwitchChar(session.game, 11), 1);
  assert.equal(getSwitchChar(session.game, 12), 0);
  assert.equal(getSwitchChar(session.game, 21), 1);
  assert.equal(getSwitchChar(session.game, 22), 0);
  assert.equal(getSwitchChar(session.game, 0), 2);
  assert.ok(fired.some((ev) => ev.id === 'ROP1-B279' && ev.site === 'vm.applyGameOverRetryReset'));
});

// ---- 2. audit-vm PG-07: Renderer.renderMap forwards { discardGamma: true } when nativePngGamma === true ----

test('audit-vm PG-07: Renderer.renderMap forwards discardGamma when nativePngGamma is true and omits it otherwise', async () => {
  const loadCalls = [];
  const renderer = new Renderer({ width: 240, height: 400, getContext: () => makeStubCtx() });
  renderer.loadImage = async (url, format, opts) => {
    loadCalls.push([url, format, opts]);
    return { tag: url, width: 10, height: 10 };
  };

  await renderer.render({
    screen: 'map',
    background: { url: 'bg-pack1', format: 'png' },
    mapW: 100,
    mapH: 100,
    sprites: [{ images: [{ url: 'sp-pack1', format: 'png' }], parts: [], x: 0, y: 0 }],
    markers: [],
    nativePngGamma: true,
  });
  await renderer.render({
    screen: 'map',
    background: { url: 'bg-other', format: 'png' },
    mapW: 100,
    mapH: 100,
    sprites: [{ images: [{ url: 'sp-other', format: 'png' }], parts: [], x: 0, y: 0 }],
    markers: [],
  });

  assert.deepEqual(loadCalls, [
    ['bg-pack1', 'png', { discardGamma: true }],
    ['sp-pack1', 'png', { discardGamma: true }],
    ['bg-other', 'png', undefined],
    ['sp-other', 'png', undefined],
  ]);
});

// ---- 3. audit-world PG-02: consumeNativeWorldPoint bounds use geometry.displayedW/H ----

function makeWorldPointHost(dims) {
  const session = new GameSession({
    mapsJson: { maps: [minimalMap(900, 0)] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: dims },
    gamePack: ROP1_PACK,
  });
  session.loadMap(900);
  const input = new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = input;
  const owner = { session, input };
  const context = vm.createContext({
    session,
    currentNativeCursorOwner: () => owner,
    nativeMenu: { isOpen: () => false },
    isRoomIdle,
    hitTestHudBottom: () => null,
    viewportGeometry,
    imageDimensions: { 0: dims },
    maps: session.mapsById,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    lastSnap: session.snapshot(),
    Date,
  });
  vm.runInContext(extractHostFunctions(APP_SOURCE, ['consumeNativeWorldPoint']).source, context);
  return { session, input, consume: () => context.consumeNativeWorldPoint() };
}

test('audit-world PG-02: consumeNativeWorldPoint checks displayedW/displayedH rather than full texture dims', () => {
  // Wide map (dims.w=400 > 240, dims.h=206) at camera.x=0: showX=0, displayedW=240, showY=97, displayedH=206.
  const wide = makeWorldPointHost({ w: 400, h: 206 });
  wide.session.camera = { x: 0, y: 0 };
  wide.session.setCursorPos(50, 100);
  wide.input.queuePoint({ x: 240, y: 150 });
  wide.consume();
  assert.deepEqual(wide.session.game.cursor, { x: 50, y: 100 }, 'x=240 outside displayedW=240 rejected');
  assert.equal(wide.input.key, null);

  wide.input.queuePoint({ x: 239, y: 150 });
  wide.consume();
  assert.equal(wide.session.game.cursor.x, 239, 'x=239 inside displayedW=240 accepted');
  assert.equal(wide.input.key?.kind, 'ok');

  // Tall synthetic map (dims.w=240, dims.h=400) at camera.y=0: showY=52, displayedH=296.
  const tall = makeWorldPointHost({ w: 240, h: 400 });
  tall.session.camera = { x: 0, y: 0 };
  tall.session.setCursorPos(50, 100);
  tall.input.queuePoint({ x: 100, y: 52 + 296 });
  tall.consume();
  assert.deepEqual(tall.session.game.cursor, { x: 50, y: 100 }, 'y=348 outside showY+displayedH rejected');
  assert.equal(tall.input.key, null);

  tall.input.queuePoint({ x: 100, y: 52 + 295 });
  tall.consume();
  assert.equal(tall.session.game.cursor.y, 295, 'y=347 inside showY+displayedH accepted');
  assert.equal(tall.input.key?.kind, 'ok');
});

// ---- 4. audit-world PG-06: slicePageForReveal center shift matches text.js (boxWidth - sum) >> 1 ----

test('audit-world PG-06: slicePageForReveal removes sum >= boxWidth zero clamp and matches centerLineOffset', () => {
  const ctx = vm.createContext({});
  vm.runInContext(extractHostFunctions(APP_SOURCE, ['slicePageForReveal']).source, ctx);

  for (const sum of [218, 219, 220]) {
    const page = {
      lines: [{
        items: [
          { char: 'A', x: 11, drawX: 11, advance: 208 },
          { char: '가', x: 219, drawX: 219, advance: sum - 208 },
        ],
      }],
    };
    const sliced = ctx.slicePageForReveal(page, 2, { align: 'center', wrapWidth: 218 });
    const expectedShift = centerLineOffset(sum, 218);
    assert.equal(sliced.lines[0].items[0].x, 11 + expectedShift, `sum=${sum} x matches centerLineOffset`);
    assert.equal(sliced.lines[0].items[0].drawX, 11 + expectedShift, `sum=${sum} drawX matches centerLineOffset`);
  }
});

// ---- 5. Blocker-2 regression: gameStep retiredEvent refreshes inspector iff INSPECT === true ----

function runRetiredEventStep({ inspect }) {
  const map = minimalMap(900, 0);
  // Condition chunk 1 (0x01) invokes function chunk 1 (opcode 23: 0x17 <itemId>) to open an acquisition popup.
  map.conditions.chunks.push({ id: 1, hex: '01' });
  map.functions.chunks.push({ id: 1, hex: '1700' });
  const session = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
    gamePack: ROP1_PACK,
  });
  session.loadMap(900);
  session.drainEffects();
  assert.equal(session.dispatchEvent(1, 1), true);
  session.tick();
  assert.equal(session.snapshot().wait, 'popup');
  assert.equal(session.snapshot().status, 'waiting');
  assert.equal(session.requestNativeWaitAck('popup', () => true), true);

  let buildInspectorCalls = 0;
  let renderGameCalls = 0;
  const ctx = vm.createContext({
    INSPECT: inspect,
    session,
    request: 1,
    lastSnap: session.snapshot(),
    screen: 'game',
    paused: false,
    halt: false,
    mg: null,
    secondary: null,
    miniLoaderOwner: null,
    choiceOwner: null,
    gameTickMs: 55,
    lastPlaytimeTick: 0,
    playtimeMs: 0,
    retainedNativePlaytimePaused: false,
    pendingNativeQuickSave: null,
    pendingNativeMenuOpen: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    timerRun: { running: true, remainingMs: 0, minutes: 0 },
    gameFrame: 5,
    flashlightPhase: 2,
    lastDialogueKey: '900:0',
    gate: { isCurrent: (token) => token === 1 },
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    isRoomIdle,
    audioOwner: { markNativeRoomReturn() {} },
    portraits: { reset() {} },
    frameLoop: Object.assign(() => {}, { nativeTimer: { period: 0 } }),
    serviceNativeMapBgm: () => {},
    processEffects: () => {},
    trackKeyFor: () => null,
    ensureTrack: () => {},
    buildInspector: () => { buildInspectorCalls += 1; },
    renderGame: () => { renderGameCalls += 1; },
    pauseWithBoundary: (err) => { throw err; },
  });
  vm.runInContext(extractHostFunctions(APP_SOURCE, ['pendingQuickSaveIsCurrent', 'gameStep']).source, ctx);
  ctx.gameStep(1);
  return {
    snap: session.snapshot(),
    lastSnap: ctx.lastSnap,
    buildInspectorCalls,
    renderGameCalls,
    gameFrame: ctx.gameFrame,
    flashlightPhase: ctx.flashlightPhase,
    lastDialogueKey: ctx.lastDialogueKey,
  };
}

test('gameStep retiredEvent calls buildInspector() iff INSPECT === true and leaves renderGame uncalled', () => {
  const withInspect = runRetiredEventStep({ inspect: true });
  assert.equal(withInspect.snap.status, 'done');
  assert.equal(isRoomIdle(withInspect.snap), true);
  assert.equal(isRoomIdle(withInspect.lastSnap), true);
  assert.equal(withInspect.gameFrame, 0);
  assert.equal(withInspect.flashlightPhase, 0);
  assert.equal(withInspect.lastDialogueKey, null);
  assert.equal(withInspect.buildInspectorCalls, 1, 'INSPECT === true refreshes #inspector on retiredEvent');
  assert.equal(withInspect.renderGameCalls, 0, 'retiredEvent holds last framebuffer without renderGame');

  const withoutInspect = runRetiredEventStep({ inspect: false });
  assert.equal(withoutInspect.snap.status, 'done');
  assert.equal(isRoomIdle(withoutInspect.snap), true);
  assert.equal(withoutInspect.gameFrame, 0);
  assert.equal(withoutInspect.flashlightPhase, 0);
  assert.equal(withoutInspect.lastDialogueKey, null);
  assert.equal(withoutInspect.buildInspectorCalls, 0, 'INSPECT === false skips buildInspector() on retiredEvent');
  assert.equal(withoutInspect.renderGameCalls, 0, 'retiredEvent holds last framebuffer without renderGame');
});

// ---- 6. ROP1-B409: applyScriptedCursorDelta vertical lower clamp under PatchPolicy ----

function makeCursorSession(policy) {
  const session = new GameSession({
    mapsJson: { maps: [minimalMap(900, 0)] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 400 } },
    gamePack: ROP1_PACK,
    policy,
  });
  session.loadMap(900);
  session.camera = { x: 10, y: 20 };
  session.setCursorPos(20, 4);
  session.cursorCameraTarget = null;
  return session;
}

const SCROLL_VIEW = Object.freeze({
  dims: { w: 275, h: 400 },
  displayed: { w: 240, h: 296 },
  maxscroll: { x: 35, y: 104 },
});

test('ROP1-B409 (patched vs strict-original): Cursor_moveY lower clamp >= 4 when camY != 0', () => {
  const patchedEvents = [];
  const patched = makeCursorSession(createPatchPolicy({
    mode: 'patched',
    onPatchFired: (ev) => patchedEvents.push(ev),
  }));
  const nextPatched = patched.applyScriptedCursorDelta(SCROLL_VIEW, 0, -2, ['y']);
  assert.equal(nextPatched.cursor.y, 4, 'patched clamps Y candidate < 4 to 4 even when camY != 0');
  assert.deepEqual(
    patchedEvents.map((ev) => ({ id: ev.id, site: ev.site, detail: ev.detail })),
    [{
      id: 'ROP1-B409',
      site: 'vm.applyScriptedCursorDelta',
      detail: { mapId: 900, axis: 'y', camera: 20, before: 2, after: 4 },
    }],
  );

  // No ROP1-B409 telemetry when camY === 0 or candidate >= 4.
  patchedEvents.length = 0;
  patched.camera = { x: 0, y: 0 };
  patched.setCursorPos(20, 4);
  patched.applyScriptedCursorDelta(SCROLL_VIEW, 0, -2, ['y']);
  patched.camera = { x: 0, y: 20 };
  patched.setCursorPos(20, 10);
  patched.applyScriptedCursorDelta(SCROLL_VIEW, 0, -2, ['y']);
  assert.equal(patchedEvents.length, 0, 'no telemetry when camY === 0 or candidate >= 4');

  const strictEvents = [];
  const strict = makeCursorSession(createPatchPolicy({
    mode: 'strict-original',
    onPatchFired: (ev) => strictEvents.push(ev),
  }));
  const nextStrict = strict.applyScriptedCursorDelta(SCROLL_VIEW, 0, -2, ['y']);
  assert.equal(nextStrict.cursor.y, 2, 'strict-original leaves Y candidate unclipped when camY != 0');
  assert.equal(strictEvents.length, 0, 'strict-original emits zero patchFired events');

  // Single-ID override enables ROP1-B409 independently of ROP1-B160.
  const b409OnlyEvents = [];
  const b409Only = makeCursorSession(createPatchPolicy({
    mode: 'strict-original',
    overrides: { 'ROP1-B409': true },
    onPatchFired: (ev) => b409OnlyEvents.push(ev),
  }));
  b409Only.setCursorPos(4, 4);
  const movedX = b409Only.applyScriptedCursorDelta(SCROLL_VIEW, -2, 0, ['x']);
  assert.equal(movedX.cursor.x, 2, 'ROP1-B160 stays off under ROP1-B409-only override');
  const movedY = b409Only.applyScriptedCursorDelta(SCROLL_VIEW, 0, -2, ['y']);
  assert.equal(movedY.cursor.y, 4, 'ROP1-B409 clamps Y under single-ID override');
  assert.deepEqual(b409OnlyEvents.map((e) => e.id), ['ROP1-B409']);
});

// ---- 7. ROP1-B410: buildSceneState + renderScene vertical shake strip clipping under PatchPolicy ----

function makeShakeHost(policy) {
  const session = new GameSession({
    mapsJson: MAPS_JSON,
    spritesJson: SPRITES_JSON,
    imageDimensions: { 0: { w: 240, h: 320 } },
    gamePack: ROP1_PACK,
    policy,
  });
  const map0 = { ...MAPS_JSON.maps.find((m) => m.id === 0), imageId: 0 };
  session.mapsById.set(0, map0);
  session.loadMap(0);

  const c = vm.createContext({
    GAME_PACK: ROP1_PACK,
    INSPECT: false,
    ROP1_HUD_DESCRIPTOR,
    STANDARD_BORDER,
    STANDARD_FILL_ALPHA,
    session,
    maps: session.mapsById,
    sprites: SPRITES_MAP,
    manifest: MANIFEST,
    catalogs: CATALOGS,
    imageDimensions: { 0: { w: 240, h: 320 } },
    iconItems: [],
    gameFrame: 0,
    pageIndex: 0,
    revealShown: 0,
    choiceOwner: null,
    mg: null,
    pagesCache: { textbox: null, nativeTextboxRetired: false, nativeRawOffset: 0, nativePagePending: false },
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    timerRun: { running: false, remainingMs: 0, expiredWhilePaused: false },
    resolveInitialBg,
    resolveSceneLayout,
    viewportGeometry,
    dialogueLayout,
    planHudForSnapshot: () => ({ outer: false, bottom: null, textRight: null }),
    groupChildren,
    singleImage,
    directionParts,
    safeDirectionParts,
    effectImagePlacement,
    portraitPlacement,
    describeCursor,
    flashlightRadiusFor,
    isRoomIdle,
    invertCountForSnapshot,
    overlayForSnapshot,
    getActivePatchPolicy,
    syncChoiceOwner: () => null,
    acquireModelForPopup: () => null,
    popupForSnapshot: () => null,
    timerRemainingMs: () => 0,
    getProfileName: () => null,
    roomFloorForMap: () => null,
    mapTitleText: () => '',
  });
  vm.runInContext(extractHostFunctions(APP_SOURCE, [
    'normalizePlacedFrame',
    'createPlacedSpriteTracker',
    'childItems',
    'bgRecordName',
    'mapSpriteDraws',
    'cursorForSnapshot',
    'placedDrawsForScene',
    'buildSceneState',
  ]).source, c);
  c.placedSprites = c.createPlacedSpriteTracker();
  return { session, c };
}

async function renderVerticalShake({ camY, dy, policy }) {
  const { session, c } = makeShakeHost(policy);
  const calls = [];
  const renderer = new Renderer({ width: 240, height: 400, getContext: () => makeStubCtx(calls) });
  const bg = { width: 240, height: 320 };
  renderer.loadImage = async (url) => (url.includes('_IMG_M_') ? bg : { width: 10, height: 10 });
  renderer.loadCursor = async () => null;
  const snap = { ...session.snapshot(), alpha: -1, camera: { x: 0, y: camY }, shake: { dx: 0, dy, callsLeft: 1 }, titleCounter: null };
  const scene = c.buildSceneState(snap);
  const res = await renderer.render(scene);
  assert.equal(res.status, 'painted');
  return {
    scene,
    fills: calls.filter((entry) => entry[0] === 'fillRect').map((entry) => entry.slice(2)),
  };
}

test('ROP1-B410 (patched vs strict-original): vertical shake blackout strip clips to uncovered rows and preserves nativeShake shape', async () => {
  const patchedEvents = [];
  const patchedPolicy = createPatchPolicy({
    mode: 'patched',
    onPatchFired: (ev) => patchedEvents.push(ev),
  });
  const strictEvents = [];
  const strictPolicy = createPatchPolicy({
    mode: 'strict-original',
    onPatchFired: (ev) => strictEvents.push(ev),
  });

  // Top edge with cameraY=3, dy=+5 (only 5 - 3 = 2 rows uncovered; native fills 5).
  const topPatched = await renderVerticalShake({ camY: 3, dy: 5, policy: patchedPolicy });
  assert.deepEqual(Object.keys(topPatched.scene.map.nativeShake), ['dx', 'dy', 'approvedB325']);
  assert.equal(topPatched.scene.map.approvedB410, true);
  assert.deepEqual(topPatched.fills, [[0, 0, 240, 400], [0, 52, 240, 2]]);

  const topStrict = await renderVerticalShake({ camY: 3, dy: 5, policy: strictPolicy });
  assert.equal(topStrict.scene.map.approvedB410, false);
  assert.deepEqual(topStrict.fills, [[0, 0, 240, 400], [0, 52, 240, 5]]);

  // Bottom edge with cameraY=22, maxY=24, dy=-5 (only 22 + 5 - 24 = 3 rows uncovered; native fills 5).
  const botPatched = await renderVerticalShake({ camY: 22, dy: -5, policy: patchedPolicy });
  assert.deepEqual(botPatched.fills, [[0, 0, 240, 400], [0, 52 + 296 - 3, 240, 3]]);

  const botStrict = await renderVerticalShake({ camY: 22, dy: -5, policy: strictPolicy });
  assert.deepEqual(botStrict.fills, [[0, 0, 240, 400], [0, 52 + 296 - 5, 240, 5]]);

  assert.deepEqual(
    patchedEvents.map((ev) => ({ id: ev.id, site: ev.site, detail: ev.detail })),
    [
      { id: 'ROP1-B410', site: 'renderer.paintMap.verticalShakeStrip', detail: { dy: 5, cameraY: 3, maxY: 24, unclipped: 5, clipped: 2 } },
      { id: 'ROP1-B410', site: 'renderer.paintMap.verticalShakeStrip', detail: { dy: -5, cameraY: 22, maxY: 24, unclipped: 5, clipped: 3 } },
    ],
  );
  assert.equal(strictEvents.length, 0, 'strict-original emits zero patchFired events');

  // At camera edge (cameraY=0, dy=+5), h === dy so zero ROP1-B410 telemetry is emitted.
  patchedEvents.length = 0;
  const edgePatched = await renderVerticalShake({ camY: 0, dy: 5, policy: patchedPolicy });
  assert.deepEqual(edgePatched.fills, [[0, 0, 240, 400], [0, 52, 240, 5]]);
  assert.equal(patchedEvents.length, 0, 'no telemetry when h === |dy|');

  // Global active PatchPolicy fallback when session.patchPolicy is null.
  const prior = getActivePatchPolicy();
  try {
    setActivePatchPolicy(STRICT_ORIGINAL_POLICY);
    const { c } = makeShakeHost(null);
    const sceneStrict = c.buildSceneState({ ...c.session.snapshot(), shake: { dx: 0, dy: 5, callsLeft: 1 }, titleCounter: null });
    assert.equal(sceneStrict.map.approvedB410, false);
    assert.equal(sceneStrict.map.patchPolicy, STRICT_ORIGINAL_POLICY);
  } finally {
    setActivePatchPolicy(prior);
  }
});
