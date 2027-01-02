// Consolidated unit suite (14 source files): tests/unit/rop1/rop1-vm-fast-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { createPack1NativeRandom } from '../../../src/packs/rop1/domain/native-random.js';
import { isRoomIdle } from '../../../src/packs/rop1/application/player-actions.js';
import { getSwitchEvent, setSwitchEvent } from '../../../src/platform/classic/state.js';
import { GameSession, MINIGAME_SUCCESS_FLAGS } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGameController as __imp_0_createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { createMiniGame, createMiniGameController as __imp_1_createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/index.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { mountMiniGame, paintOuterBands } from '../../../src/packs/rop1/presentation/minigames/view.js';
import { centerBackingRows, leftBackingRows, rightBackingRows, ROP1_HUD_DESCRIPTOR, timerDigitDraws } from '../../../src/platform/classic/native-hud.js';
import { keywordMenuPlan } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import { focusRadiusFor } from '../../../src/platform/classic/scene-plan.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { VIEWPORT, viewportGeometry } from '../../../src/platform/classic/viewport.js';
import { groupChildren, loadManifest } from '../../../src/resources/assets.js';
import { getKeywordCategory, loadCatalogs } from '../../../src/resources/catalogs.js';
import { createKeywordMenu, keywordKey, keywordTouch } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { extractDomHarness } from '../../../tools/rop-audit/rop1-input-fast-audit.mjs';
import { createMiniExitDom, createMiniExitDomFactory } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { forkSession, stateKey } from '../../../tools/rop-audit/rop1-route-branches-review.mjs';
import { createRasterMiniEnvironment } from '../../../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test, { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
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

// --- tests/rop1-hud-backing-alpha.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-hud-backing-alpha", async () => {
const env = createSoftwareCanvas(process.cwd());
after(() => env.restore());
function make(width = 240, height = 400) {
  const canvas = env.createCanvas(width, height), ctx = canvas.getContext('2d');
  const renderer = new Renderer(canvas); // construction initializes/clears its logical surface
  canvas.width = width; canvas.height = height;
  ctx.fillStyle = 'rgb(248,252,248)'; ctx.fillRect(0, 0, width, height);
  return { canvas, ctx, renderer, pixel: (x, y) => Array.from(ctx.getImageData(x,y,1,1).data) };
}

test('Pack1 backing matches the observed native white25388, not Canvas25420', () => {
  const h = make(); h.renderer.paintHudBacking(rightBackingRows(), { nativeRgb565: true });
  assert.deepEqual(h.pixel(188,385), [96,100,96,255]);
  assert.equal((96>>3)<<11 | (100>>2)<<5 | (96>>3), 25388);
  assert.deepEqual(h.pixel(187,385), [248,252,248,255], 'rounded edge is unchanged');
  assert.deepEqual(h.pixel(180,390), [248,252,248,255]);
});

test('all65536 RGB565 destinations use the original alpha150 integer contract', () => {
  const h = make(256,256), data = h.ctx.createImageData(256,256);
  for (let word=0;word<65536;word++) data.data.set([(word>>11)<<3,((word>>5)&63)<<2,(word&31)<<3,255],word*4);
  h.ctx.putImageData(data,0,0);
  h.renderer.paintHudBacking([{x:0,y:0,w:256,h:256}], { nativeRgb565: true });
  const result=h.ctx.getImageData(0,0,256,256).data;
  for(let word=0;word<65536;word++) assert.deepEqual(Array.from(result.slice(word*4,word*4+4)),
    [(((word>>11)*105)>>8)<<3,((((word>>5)&63)*105)>>8)<<2,(((word&31)*105)>>8)<<3,255],String(word));
});

test('left center right geometry shades each included pixel once, without expanding corners', () => {
  const h=make(), rows=[...leftBackingRows(),...centerBackingRows(),...rightBackingRows()];
  h.renderer.paintHudBacking(rows,{nativeRgb565:true});
  const rgba=h.ctx.getImageData(0,0,240,400).data;
  for(let y=384;y<400;y++)for(let x=0;x<240;x++){
    const hits=rows.filter(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h).length;
    assert.ok(hits<=1);assert.deepEqual(Array.from(rgba.slice((y*240+x)*4,(y*240+x)*4+4)),hits?[96,100,96,255]:[248,252,248,255]);
  }
});

for(const kind of ['menu','skip']) test(`Pack1 ${kind} caller opts into native backing without moving its label`,()=>{
  const h=make(),draws=[];h.renderer.drawAnchored=(...args)=>draws.push(args);
  h.renderer.paintHudTextRight(kind,Array.from({length:6},(_,id)=>({id})),ROP1_HUD_DESCRIPTOR);
  assert.deepEqual(h.pixel(188,385),[96,100,96,255]);
  assert.equal(draws.length,1);assert.equal(draws[0][0].id,kind==='menu'?2:5);
});

test('Pack1 idle full bottom applies native backing to all three panels',()=>{
  const h=make();h.renderer.drawAnchored=()=>{};h.renderer.drawNativeScreenImageClip=()=>{};
  h.renderer.paintHudFullBottom([],{},ROP1_HUD_DESCRIPTOR);
  for(const x of [10,120,220])assert.deepEqual(h.pixel(x,395),[96,100,96,255]);
});

test('direct default and nonPack1 fallback callers retain Canvas alpha',()=>{
  const h=make();h.renderer.paintHudBacking(rightBackingRows());
  assert.deepEqual(h.pixel(188,385),[102,104,102,255]);
  for(const id of [3,4,5,6]){
    const other=make();other.renderer.drawAnchored=()=>{};
    other.renderer.paintHudTextRight('skip',[],{...ROP1_HUD_DESCRIPTOR,id});
    assert.deepEqual(other.pixel(188,385),[102,104,102,255]);
  }
});

test('Pack2 specialized HUD never calls the Pack1 backing branch',()=>{
  const h=make(),calls=[];h.renderer.paintHudBacking=()=>{throw new Error('Pack1 backing in Pack2');};
  h.renderer.paintRoP2Band=(...args)=>calls.push(args);h.renderer.drawAnchored=()=>{};
  const hud={id:2,skipLabel:{child:0,x:211,y:392,anchor:9}};
  h.renderer.paintHudFullBottom([],null,hud);h.renderer.paintHudTextRight('menu',[],hud);h.renderer.paintHudTextRight('skip',[],hud);
  assert.equal(calls.length,2);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-keyword-page-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-keyword-page-touch", async () => {
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(
  new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8',
)));

function pageTwoFixture() {
  const categoryIds = [];
  for (let id = 0; id < 80; id++) {
    if (getKeywordCategory(catalogs, id) === 1) categoryIds.push(id);
  }
  const keywordStates = new Array(80).fill(0);
  for (const id of categoryIds.slice(0, 30)) keywordStates[id] = 2;
  const context = { keywordStates, catalogs, packId: 1 };
  let menu = createKeywordMenu({
    keywordStates, catalogs, category: 1, focus: 'grid', selectedIndex: 0,
  });
  for (let row = 0; row < 5; row++) menu = keywordKey(menu, -2, context).state;
  assert.equal(menu.selectedIndex, 25);
  assert.equal(menu.page, 1);
  const topLeft = keywordMenuPlan(menu, context).ops.find(
    (op) => op.op === 'touch-zone' && op.listIndex === 25,
  );
  assert.ok(topLeft, 'page 2 top-left cell has a touch zone');
  // Approved ROP1-B212 (S05-T05) / ROP1-B219 (S05-T12): the plan's Pack-1
  // zone is state-aware (selected mark + NEW badge), so its corner is not a
  // stable interior point for a different focus state. These tests exercise
  // B35 page-2 selection, not the art union: use the native cell interior.
  return { context, menu, x: 66 + 1 + 5, y: 138 + 1 + 5 };
}

test('ROP1-B35 (S12-03) Pack 1 page-2 keyboard selection stays on page 2 after touch', () => {
  // Native Menu_ProcessTouchTable 0x51d30 (0x51e68..0x51e74) stored only row*5+col;
  // approved ROP1-B35 adds pageStart to select the visible item on page 2.
  const { context, menu, x, y } = pageTwoFixture();
  const touched = keywordTouch(menu, x, y, context);
  assert.deepEqual(touched.effect, {
    type: 'open-keyword-detail',
    id: menu.enabledIds[25],
    listIndex: 25,
    markRead: true,
  });
  assert.equal(touched.state, menu);
});

test('ROP1-B35 (S12-03) Pack 1 category-focus page-2 touch enters grid directly when already on cell 25', () => {
  // Native Menu_ProcessTouchTable 0x51d30; approved ROP1-B35 keeps index 25.
  const { context, menu, x, y } = pageTwoFixture();
  const cancelled = keywordKey(menu, -16, context);
  assert.equal(cancelled.state.focus, 'category');
  assert.equal(cancelled.state.selectedIndex, 25);
  assert.equal(cancelled.state.page, 1);

  const first = keywordTouch(cancelled.state, x, y, context);
  assert.equal(first.effect, null);
  assert.equal(first.state.focus, 'grid');
  assert.equal(first.state.selectedIndex, 25);
  assert.equal(first.state.page, 1);
});

test('non-Pack-1 page-2 touch keeps the global selection behavior', () => {
  const { context, menu, x, y } = pageTwoFixture();
  const touched = keywordTouch(menu, x, y, { ...context, packId: 2 });
  assert.deepEqual(touched.effect, {
    type: 'open-keyword-detail',
    id: menu.enabledIds[25],
    listIndex: 25,
    markRead: true,
  });
  assert.equal(touched.state, menu);
});

test('ROP1-B35 (S12-03) the shipped 43-row story category stays on page2/ID42', () => {
  // Menu_ProcessTouchTable 0x51d54..0x51d64 uses the page for row count;
  // 0x51e68..0x51e74 stored only row*5+col; approved ROP1-B35 preserves page 2 index 25.
  const keywordStates = Array(80).fill(2);
  const context = { catalogs, keywordStates, packId: 1 };
  const menu = createKeywordMenu({ ...context, category: 1, focus: 'grid', selectedIndex: 25 });
  assert.equal(menu.count, 43);
  assert.equal(menu.enabledIds[25], 42);
  assert.equal(menu.page, 1);
  const touched = keywordTouch(menu, 66, 138, context);
  assert.deepEqual(touched.effect, {
    type: 'open-keyword-detail',
    id: 42,
    listIndex: 25,
    markRead: true,
  });
  assert.equal(touched.state.selectedIndex, 25);
  assert.equal(touched.state.page, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-l9-dryer-integration.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-l9-dryer-integration", async () => {
      const createMiniGameController = __imp_0_createMiniGameController;
// MiniGame_KeyProc 0x543ac/0x543dc/0x54408 samples gate/cap/write separately.
// MiniGame_Process 0x53ce8..0x53d38 tests the previous rendered stages before
// the popup guard and its own clock read at 0x53d54; 0x53ea4..0x53eb8 clears
// the pending key on every solved frame, including an ignored popup key.
test('INT-09: dryer clock samples preserve the previous-stage win and solved-key reset', () => {
  let wall = 100000, samples = [];
  const session = new MiniGameSession({ id: 1 });
  session.dispatch({ type: 'confirm' });
  const paints = [], exits = [];
  const controller = createMiniGameController(session, {
    nativeDryerInput: true,
    now: () => samples.length ? samples.shift() : wall,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
    onPaint: snapshot => paints.push(snapshot), onExit: result => exits.push(result),
  });
  try {
    controller.press(5);
    for (const index of [0, 1, 2]) {
      session.heat[index] = 1600;
      session.stages[index] = 2;
    }
    session.heat[5] = 1499;
    session.stages[5] = 1;
    session.heat[3] = 1000;
    session.releasedAt[3] = 1000;
    session.decayDelay[3] = 0;

    // Bookkeeping, KeyProc gate/cap/write, then a later Process sample.
    samples = [101499, 101499, 101499, 101500, 101600];
    controller.step();
    assert.equal(session.heat[5], 1500);
    assert.equal(session.stages[5], 2);
    assert.equal(session.heat[3], 400, 'cooling uses its separate Process sample');
    assert.equal(session.popup, -1, 'the newly painted winning stage waits until the next Process');
    assert.deepEqual(samples, []);

    // The previous picture is solved: KeyProc still samples, but Process
    // opens success and returns before its ordinary cooling clock read.
    samples = [101601, 101601, 101601, 101602];
    controller.step();
    assert.equal(session.heat[5], 1602);
    assert.equal(session.heat[3], 400);
    assert.equal(session.popup, 2);
    assert.deepEqual(samples, []);
    assert.equal(controller._pendingNativeKey, null);

    for (const key of ['ArrowUp', 'ArrowRight', '*']) {
      wall = 101700;
      controller.routeKeyEvent({ key, code: key === '*' ? 'NumpadMultiply' : key });
      assert.equal(controller._pendingNativeKey.key, key);
      controller.step();
      assert.equal(controller._pendingNativeKey, null);
      assert.equal(session.popup, 2);
    }
    const paintCount = paints.length;
    controller.routeKeyEvent({ key: 'Enter', code: 'Enter' });
    controller.step();
    assert.equal(controller.finished, true);
    assert.equal(paints.length, paintCount, 'success ACK exits before Process and paint');
    assert.equal(exits.length, 1);
    assert.equal(exits[0].successFlag, 105);
  } finally {
    controller.destroy();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-loader-owner-phase.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-loader-owner-phase", async () => {
// Independent stage expectations from unchanged ARM: EventMgr_Render
// 0x3962c..638 retires into loader7 without a paint; NEXT LoadFrame_Process
// 0x4d728 loads/C0, then the destination Render services tickMovie once.
// Synthetic bytecode here tests owner contracts, not natural-route coverage.
function map(id, code = '') {
  return { id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: code }] },
    strings: { entries: [{ id: 0, text: 'destination' }, { id: 1, text: 'replacement' }] } };
}
function fixture({ source = '1902', destination = '0e05', third = '', pack = 1, recheck = null } = {}) {
  const origin = map(105, source);
  if (recheck !== null) {
    origin.conditions.chunks.push({ id: 1, hex: '02' });
    origin.functions.chunks.push({ id: 2, hex: recheck });
  }
  const context = { mapsJson: { maps: [origin, map(2, destination), map(3, third)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
    nativeRandom: createPack1NativeRandom() };
  const s = new GameSession(context);
  if (pack !== 1) s.gamePack = { ...s.gamePack, id: pack }; // Scope control, not other APK evidence.
  s.loadMap(105); s.drainEffects();
  return { s, context };
}
const loader = (originMapId = 105, targetMapId = 2) => ({ kind: 7, reason: 'event-map', originMapId, targetMapId });
const boundaries = effects => effects.filter(e => e.type === 'frameBoundary');
function assertRetired(s, origin = 105, target = 2) {
  assert.equal(s.mapId, origin);
  assert.equal(s.wait, 'loader');
  assert.equal(s.snapshot().status, 'waiting');
  assert.equal(isRoomIdle(s.snapshot()), false);
  assert.deepEqual(s.pendingLoader, loader(origin, target));
  assert.equal(s.pendingMapId, null);
  assert.deepEqual(s.funcQueue, []);
  assert.equal(s.skipping, false);
}

test('opcode25 retires the old event; only next public tick loads and services destination delay once', () => {
  const { s } = fixture();
  assert.equal(s.wait, 'yield'); assert.equal(s.pendingMapId, 2);
  s.tick(); assertRetired(s);
  const retired = s.drainEffects();
  assert.deepEqual(boundaries(retired), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...loader() }]);
  assert.equal(retired.some(e => e.type === 'mapEnter'), false);
  s.tick();
  assert.equal(s.mapId, 2); assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 4);
  assert.equal(s.pendingLoader, null);
  const initialized = s.drainEffects();
  assert.deepEqual(boundaries(initialized), [{ type: 'frameBoundary', owner: 'loader', phase: 'initialized',
    ...loader(), destinationRenderOwner: 'event', dialogueReadyAtRenderStart: false }]);
  assert.ok(initialized.findIndex(e => e.type === 'frameBoundary') < initialized.findIndex(e => e.type === 'mapEnter'));
  assert.equal(initialized.filter(e => e.type === 'mapEnter').length, 1);
  s.tick(); assert.equal(s.delayTicks, 3); assert.deepEqual(boundaries(s.drainEffects()), []);
});

test('opcode25 trailing instructions still precede loader installation', () => {
  const { s } = fixture({ source: '19020e02' });
  s.tick(); assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 2); assert.equal(s.pendingLoader, null);
  s.tick(); assert.equal(s.wait, 'delay');
  s.tick(); assertRetired(s);
  const types = s.drainEffects().map(e => e.type);
  assert.ok(types.indexOf('delay') < types.indexOf('mapLoad'));
  assert.equal(types.includes('mapEnter'), false);
  s.tick(); assert.equal(s.mapId, 2);
});

test('status-change C1 recheck finishes before a pending map becomes loader-owned', () => {
  const { s } = fixture({ recheck: '0e02' });
  s.notifyStatusChanged(); s.tick();
  assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 2);
  assert.equal(s.pendingMapId, 2); assert.equal(s.pendingLoader, null);
  s.tick(); assert.equal(s.wait, 'delay');
  s.tick(); assertRetired(s);
  const effects = s.drainEffects();
  assert.equal(effects.filter(e => e.type === 'statusRecheck').length, 1);
  assert.ok(effects.findIndex(e => e.type === 'statusRecheck') < effects.findIndex(e => e.type === 'mapLoad'));
  s.tick(); assert.equal(s.mapId, 2);
});

test('skip drain cannot consume a loader after endEvent cleared the skip flag', () => {
  const { s } = fixture({ source: '19020e02' });
  s.setSkipEvent(true); s.tick(); assertRetired(s);
  assert.equal(s.drainEffects().some(e => e.type === 'mapEnter'), false);
  s.tick(); assert.equal(s.mapId, 2); assert.equal(s.delayTicks, 4);
});

test('normal/skip helper reentry and didRender hold pending loader until outer tick', () => {
  const { s } = fixture(); s.tick(); s.drainEffects();
  const saved = s.serialize();
  s.tickNormal(); s.didRender();
  assert.deepEqual(s.serialize(), saved);
  s.setSkipEvent(true); s.tickSkipping();
  assert.deepEqual(s.serialize(), saved);
  assert.deepEqual(s.drainEffects(), []);
  s.tick(); assert.equal(s.mapId, 2);
});

test('chained destination loader is installed but never recursively consumed in the same tick', () => {
  const { s } = fixture({ destination: '1903', third: '0e05' });
  s.tick(); s.drainEffects(); s.tick(); assertRetired(s, 2, 3);
  const effects = s.drainEffects(), phase = boundaries(effects);
  assert.deepEqual(phase.map(e => [e.phase, e.originMapId, e.targetMapId]), [['initialized', 105, 2], ['retired', 2, 3]]);
  assert.equal(phase[0].destinationRenderOwner, 'event');
  assert.equal(effects.filter(e => e.type === 'mapEnter').length, 1);
  s.tick(); assert.equal(s.mapId, 3); assert.equal(s.delayTicks, 4);
});

test('same-map reload retains real loader ownership and emits both boundaries in order', () => {
  const { s } = fixture({ source: '1969' }); // C0 requests itself; every re-entry repeats it.
  s.tick(); assertRetired(s, 105, 105); s.drainEffects();
  s.tick(); assertRetired(s, 105, 105);
  assert.deepEqual(boundaries(s.drainEffects()).map(e => e.phase), ['initialized', 'retired']);
});

test('idle destination does not run an extra camera Process or old-sprite release', () => {
  const { s } = fixture({ destination: '' });
  const camera = s.progressCursorCamera, release = s.releaseFinishedSprite;
  let cameraCalls = 0, releases = 0;
  s.progressCursorCamera = function () { cameraCalls++; return camera.call(this); };
  s.releaseFinishedSprite = function () { releases++; return release.call(this); };
  s.tick(); s.drainEffects(); cameraCalls = 0; releases = 0;
  s.tick();
  assert.equal(isRoomIdle(s.snapshot()), true); assert.equal(cameraCalls, 0); assert.equal(releases, 0);
  assert.equal(boundaries(s.drainEffects())[0].destinationRenderOwner, 'room');
  s.tick(); assert.equal(cameraCalls, 1); assert.equal(releases, 1);
});

test('destination delay1 finishes in its Render, distinct from C0 already-idle owner', () => {
  const { s } = fixture({ destination: '0e01' }); s.tick(); s.drainEffects(); s.tick();
  assert.equal(isRoomIdle(s.snapshot()), true);
  assert.equal(boundaries(s.drainEffects())[0].destinationRenderOwner, 'event');
});

test('C0 direct dialogue is ready before destination Render and may reveal that frame', () => {
  const { s } = fixture({ destination: '25ff00' }); s.tick(); s.drainEffects(); s.tick();
  assert.equal(s.wait, 'dialogue'); assert.equal(s.dialogue.rawText, 'destination');
  const boundary = boundaries(s.drainEffects())[0];
  assert.equal(boundary.destinationRenderOwner, 'event'); assert.equal(boundary.dialogueReadyAtRenderStart, true);
});

test('C0 delay1 then dialogue is created during Render, so it is not reveal-ready at entry', () => {
  const { s } = fixture({ destination: '0e0125ff00' }); s.tick(); s.drainEffects(); s.tick();
  assert.equal(s.wait, 'dialogue');
  assert.equal(boundaries(s.drainEffects())[0].dialogueReadyAtRenderStart, false);
});

test('dialogue identity replacement by render service invalidates the readiness receipt', () => {
  const { s } = fixture({ destination: '25ff00' }); s.tick(); s.drainEffects();
  const tickNormal = s.tickNormal;
  s.tickNormal = function () {
    if (this.mapId === 2 && this.dialogue) this.dialogue = { ...this.dialogue };
    return tickNormal.call(this);
  };
  s.tick(); assert.equal(boundaries(s.drainEffects())[0].dialogueReadyAtRenderStart, false);
});

test('snapshot and debug serialize deep-copy the pending request; deserialize resumes exactly once', () => {
  const { s, context } = fixture(); s.tick(); s.drainEffects();
  const copy = s.snapshot(); copy.pendingLoader.targetMapId = 3;
  assert.equal(s.pendingLoader.targetMapId, 2);
  const payload = JSON.parse(JSON.stringify(s.serialize())), original = JSON.stringify(payload);
  const restored = GameSession.deserialize(payload, context);
  assert.deepEqual(restored.serialize(), s.serialize()); assert.notEqual(restored.pendingLoader, payload.pendingLoader);
  restored.tick(); assert.equal(restored.mapId, 2); assert.equal(s.mapId, 105);
  s.tick(); assert.deepEqual(restored.snapshot(), s.snapshot());
  assert.equal(JSON.stringify(payload), original);
});

test('legacy debug continuation without pendingLoader still restores outside loader wait', () => {
  const { s, context } = fixture(); const saved = s.serialize(); delete saved.pendingLoader;
  const restored = GameSession.deserialize(saved, context);
  assert.equal(restored.pendingLoader, null); assert.equal(restored.wait, 'yield');
});

const malformed = [
  ['missing payload', p => { delete p.pendingLoader; }],
  ['wrong owner', p => { p.wait = null; }],
  ['wrong kind', p => { p.pendingLoader.kind = 6; }],
  ['mini not implemented', p => { p.pendingLoader.reason = 'mini-return'; }],
  ['wrong origin', p => { p.pendingLoader.originMapId = 2; }],
  ['unknown target', p => { p.pendingLoader.targetMapId = 404; }],
  ['fraction target', p => { p.pendingLoader.targetMapId = 2.5; }],
  ['extra closure state', p => { p.pendingLoader.frame = 4; }],
  ['runnable tail', p => { p.funcQueue = [{ id: 1, pc: 1 }]; }],
  ['competing mini', p => { p.pendingRequest = { type: 'minigame', id: 0 }; }],
  ['unconsumed script target', p => { p.pendingMapId = 3; }],
  ['old skip', p => { p.skipping = true; }],
  ['malformed skip', p => { p.skipping = 'false'; }],
  ['unconsumed delay', p => { p.delayTicks = 1; }],
  ['competing yield action', p => { p.yieldTo = { op: 19, id: 0 }; }],
  ['old textbox', p => { p.dialogue = { rawText: 'old owner' }; }],
];
for (const [name, mutate] of malformed) test(`deserialize rejects loader negative control: ${name}`, () => {
  const { s, context } = fixture(); s.tick(); const p = s.serialize(); mutate(p);
  assert.throws(() => GameSession.deserialize(p, context), /loader/);
});

test('actual fork and state key preserve independent pending-loader destinations', () => {
  const { s } = fixture(); s.tick(); const branch = forkSession(s);
  assert.equal(stateKey(branch), stateKey(s)); assert.notEqual(branch.pendingLoader, s.pendingLoader);
  branch.pendingLoader.targetMapId = 3;
  assert.notEqual(stateKey(branch), stateKey(s)); assert.equal(s.pendingLoader.targetMapId, 2);
  branch.tick(); assert.equal(branch.mapId, 3); assert.equal(s.mapId, 105);
});

test('loader blocks checkpoints/loadMap/menu; idle checkpoint format and timer survive', () => {
  const { s } = fixture({ destination: '' }); s.game.timer = { minutes: 5, running: true };
  s.tick();
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  assert.throws(() => s.loadMap(3), /busy/);
  assert.throws(() => s.returnToMenu(), /loader/);
  assertRetired(s);
  s.wait = null; // malformed direct-state negative control must not bypass the pending guard.
  assert.throws(() => s.exportCheckpoint(), /pending/);
  assert.throws(() => s.loadMap(3), /busy/);
  assert.throws(() => s.returnToMenu(), /loader/);
  s.wait = 'loader'; s.tick();
  const checkpoint = s.exportCheckpoint({ timerRemainingMs: 1234 });
  assert.deepEqual(checkpoint.timer, { minutes: 5, running: true });
  assert.equal(checkpoint.timerRemainingMs, 1234);
  assert.equal(Object.hasOwn(checkpoint, 'pendingLoader'), false);
  assert.equal(Object.hasOwn(checkpoint, 'nativeRandom'), false);
  s.loadMap(3); assert.equal(s.pendingLoader, null);
  s.returnToMenu(); assert.equal(s.pendingLoader, null); assert.equal(s.mapId, null);
});

test('new-game reset clears a pending loader without resetting process RNG lifetime', () => {
  const { s } = fixture(); s.tick(); const random = s.nativeRandom; random.next(); const history = random.snapshot();
  s.startNewGame(); assert.equal(s.pendingLoader, null); assert.equal(s.wait, 'yield');
  assert.equal(s.nativeRandom, random); assert.deepEqual(random.snapshot(), history);
});

test('immediate-load negative control is rejected by the old-owner stage assertions', () => {
  const { s } = fixture(); s.tick(); s.enterMap(2); // Counterfactual old implementation.
  assert.throws(() => assertRetired(s));
});

test('ordinary no-loader event retirement remains unchanged', () => {
  const { s } = fixture({ source: '0e01' }); s.tick();
  assert.equal(s.wait, null); assert.equal(s.mapId, 105); assert.equal(s.pendingLoader, null);
  assert.deepEqual(boundaries(s.drainEffects()), []);
});

for (const pack of [2, 3, 4]) test(`generic Pack${pack} shared-base path retains immediate load and snapshot shape`, () => {
  const { s } = fixture({ pack }); s.tick();
  assert.equal(s.mapId, 2); assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 5);
  assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), false);
  assert.equal(Object.hasOwn(s.serialize(), 'pendingLoader'), false);
  assert.deepEqual(boundaries(s.drainEffects()), []);
});

test('pack-specific loader validation: non-Pack-1 controls reject Pack 1 loader owner payload', () => {
  const { s } = fixture(); s.tick(); const p = s.serialize();
  for (const id of [2, 3, 4, 5, 6]) {
    s.gamePack = { ...s.gamePack, id };
    assert.throws(() => s.validateWaitPayload(p), /loader owner/, `pack ${id} must reject invalid loader owner`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mapfx-group-fixed.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mapfx-group-fixed", async () => {
/**
 * Proof suite: Map-effect group fixes (Opcode 45 cover, Opcode 41 blind,
 * Opcode 48 flash, Opcode 44 screen alpha, Opcode 46 hold, Opcode 0/3 focus).
 *
 * Native binary evidence:
 * - Cover In/Out (Map_SetEffCoverIn 0x4e834 / CoverOut 0x4e8d4, drawMap 0x4fe00..0x50258):
 *   counter = type (+0x47), step = span/type (+0x46), dir 1 top, dir 2 bottom, dir 3 left, dir 4 right.
 *   Band thickness showH/15 (0x50918). Rect = (showX, showY, showW, showH).
 * - Blind (Map_setBlind 0x4e748, drawMap 0x4fd24..0x4fdf8):
 *   counter = type (+0x47), step = 20/type (+0x46), stripes = showH/20 from showY across showW.
 * - Flash (Map_SetEffFlash 0x4e97c, drawMap 0x4ff20..0x4ff90):
 *   counter = count (+0x47), even counter draws (including 0), spans count+1 ticks. Rect = show rect.
 * - Screen Alpha (EventMgr_setScreenEffect 0x3837c, tickAlpha 0x352dc):
 *   floor = tail (operand 4), stops at floor; does not restart alpha unless saturated (255/0).
 * - Instant Hold (EventMgr_onFunctions 0x38a18 / 0x38c08):
 *   46(1) sets color to (0,0,0) and alpha to 0; non-1 sets alpha to -1.
 * - Focus Object (Map_setFocusObject 0x4f3cc):
 *   Camera state 1 smooth scroll, no iris mask, no hold, no persistent spotlight.
 * - Direct Focus (Map_setFoucsDirectMove 0x4f08c):
 *   2-tick direct camera delay + 10-tick closing iris (radius 260..80) -> persistent spot 60 (12 ticks).
 */

function synthMap({ id = 900, conds = ['01'], funcs = [''], imageId = 0, strings = [], sprites = [] } = {}) {
  return {
    id, imageId, doors: [], sprites,
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: strings.map(([textId, text]) => ({ id: textId, text })) },
  };
}

const synthSession = (map, imageDimensions = { 0: { w: 240, h: 206 } }) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions,
});

function ticksWhile(session, kind, limit = 500) {
  let n = 0;
  while (session.snapshot().wait === kind) {
    if (n++ > limit) throw new Error(`${kind} stall`);
    session.tick();
  }
  return n;
}

function assertMapEffectCompletion(session, count) {
  for (let i = 0; i < count; i++) session.tick();
  assert.equal(session.snapshot().mapEffect.counter, 0, 'counter 0 remains drawable');
  session.tick();
  assert.equal(session.snapshot().mapEffect, null, 'count+1 clears effect painting');
  assert.equal(session.snapshot().wait, 'mapEffect', 'original owner still waits on completion tick');
  assert.equal(ticksWhile(session, 'mapEffect'), 1, 'next owner tick resumes bytecode');
}

/** Mock Canvas2D context recording draw operations and pixel stats. */
function createRasterContext(width, height, defaultColor = [128, 128, 128]) {
  const buffer = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    buffer[i * 4 + 0] = defaultColor[0];
    buffer[i * 4 + 1] = defaultColor[1];
    buffer[i * 4 + 2] = defaultColor[2];
    buffer[i * 4 + 3] = 255;
  }
  const fills = [];
  const pixelWrites = [];
  const ctx = {
    canvas: { width, height },
    fillStyle: '#000',
    globalAlpha: 1,
    fills,
    pixelWrites,
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
        const sx = x + col, sy = y + row;
        if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
        const source = (sy * width + sx) * 4;
        data.set(buffer.subarray(source, source + 4), (row * w + col) * 4);
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      pixelWrites.push({ x, y, w: image.width, h: image.height });
      for (let row = 0; row < image.height; row++) for (let col = 0; col < image.width; col++) {
        const dx = x + col, dy = y + row;
        if (dx < 0 || dy < 0 || dx >= width || dy >= height) continue;
        const source = (row * image.width + col) * 4;
        buffer.set(image.data.subarray(source, source + 4), (dy * width + dx) * 4);
      }
    },
    fillRect(x, y, w, h) {
      fills.push({ style: ctx.fillStyle, alpha: ctx.globalAlpha, x, y, w, h });
      let r = 0;
      let g = 0;
      let b = 0;
      if (ctx.fillStyle === '#fff' || ctx.fillStyle === 'rgb(255,255,255)') {
        r = 255; g = 255; b = 255;
      } else if (ctx.fillStyle === 'rgb(255,0,0)') {
        r = 255; g = 0; b = 0;
      }
      const alpha = ctx.globalAlpha;
      const x0 = Math.max(0, Math.floor(x));
      const y0 = Math.max(0, Math.floor(y));
      const x1 = Math.min(width, Math.floor(x + w));
      const y1 = Math.min(height, Math.floor(y + h));
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          const idx = (py * width + px) * 4;
          buffer[idx + 0] = Math.round(buffer[idx + 0] * (1 - alpha) + r * alpha);
          buffer[idx + 1] = Math.round(buffer[idx + 1] * (1 - alpha) + g * alpha);
          buffer[idx + 2] = Math.round(buffer[idx + 2] * (1 - alpha) + b * alpha);
        }
      }
    },
    getPixel(x, y) {
      const idx = (y * width + x) * 4;
      return [buffer[idx], buffer[idx + 1], buffer[idx + 2]];
    },
  };
  return ctx;
}

function createMockRenderer(ctx) {
  const host = Object.create(Renderer.prototype);
  host.ctx = ctx;
  return host;
}

// ---------------------------------------------------------------------------
// 1. Opcode 45 Cover Wipe: Counter, Step, Directions, Show Rect & Band Size
// ---------------------------------------------------------------------------

test('Opcode 45: effect finishes at type+1, owner resumes next tick; step is span/type at two sizes', () => {
  // Standard 240x206 room: showH = 206, showW = 240.
  // 45(5, 0): packed 5 (inward, type 5), speedByte 0 -> speed 1 (top-down).
  // span = showH = 206. step = Math.floor(206 / 5) = 41.
  // Native procCamera runs type+1 = 6 ticks (ticks 1..6).
  const s1 = synthSession(synthMap({ funcs: ['', '2d0500'] }), { 0: { w: 240, h: 206 } });
  s1.loadMap(900);
  assert.equal(s1.snapshot().wait, 'mapEffect');
  const fx1 = s1.snapshot().mapEffect;
  assert.equal(fx1.kind, 'coverIn');
  assert.equal(fx1.type, 5);
  assert.equal(fx1.counter, 5);
  assert.equal(fx1.step, 41);
  assert.equal(fx1.showX, 0);
  assert.equal(fx1.showY, 97);
  assert.equal(fx1.showW, 240);
  assert.equal(fx1.showH, 206);
  assertMapEffectCompletion(s1, 5);
  assert.equal(s1.snapshot().mapEffect, null);

  // Second display size: 176x206 map (narrower room).
  // showX = (240-176)>>1 = 32, showW = 176, showY = 97, showH = 206.
  // 45(105, 2): packed 105 (outward, type 5), speedByte 2 -> speed 3 (left-to-right, horizontal).
  // span = showW = 176. step = Math.floor(176 / 5) = 35.
  const s2 = synthSession(synthMap({ funcs: ['', '2d6902'] }), { 0: { w: 176, h: 206 } });
  s2.loadMap(900);
  assert.equal(s2.snapshot().wait, 'mapEffect');
  const fx2 = s2.snapshot().mapEffect;
  assert.equal(fx2.kind, 'coverOut');
  assert.equal(fx2.type, 5);
  assert.equal(fx2.counter, 5);
  assert.equal(fx2.speed, 3);
  assert.equal(fx2.step, 35);
  assert.equal(fx2.showX, 32);
  assert.equal(fx2.showY, 97);
  assert.equal(fx2.showW, 176);
  assert.equal(fx2.showH, 206);
  assertMapEffectCompletion(s2, 5);
});

test('Opcode 45 direction mapping: dir 2 is bottom-up, dir 3 is left-to-right (asserted by painted pixels)', () => {
  // Test dir 2 (bottom-up): speed 2.
  // showBox = (0, 97, 240, 206). Bottom edge = 97 + 206 = 303.
  // At progress 1 (covered = 41px), bottom rows (y = 303 - 41 = 262 to 302) must be black,
  // while top rows (y = 97 to 150) must remain unpainted (grey).
  const ctx2 = createRasterContext(240, 400, [200, 200, 200]);
  const host2 = createMockRenderer(ctx2);
  host2.paintMapEffect({
    kind: 'coverOut', type: 5, speed: 2, counter: 4, total: 5, step: 41,
    showX: 0, showY: 97, showW: 240, showH: 206,
  });
  // Check pixel at bottom of room (x=120, y=280): must be black [0, 0, 0]
  assert.deepEqual(ctx2.getPixel(120, 280), [0, 0, 0], 'dir 2 bottom rows must be covered first');
  // Check pixel at top of room (x=120, y=110): must be original grey [200, 200, 200]
  assert.deepEqual(ctx2.getPixel(120, 110), [200, 200, 200], 'dir 2 top rows must NOT be covered');

  // Test dir 3 (left-to-right): speed 3.
  // showBox = (0, 97, 240, 206).
  // At progress 1 (covered = 48px), left columns (x = 0 to 47) must be black,
  // while right columns (x = 100 to 239) must remain unpainted (grey).
  const ctx3 = createRasterContext(240, 400, [200, 200, 200]);
  const host3 = createMockRenderer(ctx3);
  host3.paintMapEffect({
    kind: 'coverOut', type: 5, speed: 3, counter: 4, total: 5, step: 48,
    showX: 0, showY: 97, showW: 240, showH: 206,
  });
  // Check pixel at left (x=20, y=200): must be black [0, 0, 0]
  assert.deepEqual(ctx3.getPixel(20, 200), [0, 0, 0], 'dir 3 left columns must be covered first');
  // Check pixel at right (x=150, y=200): must be original grey [200, 200, 200]
  assert.deepEqual(ctx3.getPixel(150, 200), [200, 200, 200], 'dir 3 right columns must NOT be covered');
});

test('Opcode 45 opaque body stays in the show box while soft bands extend into the letterbox', () => {
  const ctx = createRasterContext(240, 400, [150, 150, 150]);
  const host = createMockRenderer(ctx);
  // Full coverOut at counter 0 (all 206px covered inside show box).
  host.paintMapEffect({
    kind: 'coverOut', type: 5, speed: 1, counter: 0, total: 5, step: 41,
    showX: 0, showY: 97, showW: 240, showH: 206,
  });
  // Inside show box (y=150): black
  assert.deepEqual(ctx.getPixel(120, 150), [0, 0, 0]);
  // Top letterbox band (y=70, in play rect y=52..96): untouched grey
  assert.deepEqual(ctx.getPixel(120, 70), [150, 150, 150], 'top letterbox band must remain untouched');
  // drawMap 0x50044..0x50088 emits the full alpha140 strip at y315;
  // DM_FillRectAlphaRGB 0x32b50..0x32bb4 clips to LCD, not showY+showH.
  assert.deepEqual(ctx.getPixel(120, 320), [64, 64, 64], 'the second soft band darkens the bottom letterbox');
});

test('Opcode 45 soft edge band thickness is showH/15 (13px for 206-tall map, 19px for 296-tall map)', () => {
  // 206-tall map: showH / 15 = Math.floor(206 / 15) = 13px.
  // Approved ROP1-B156 (S04-V02): the body is floor(span*k/total), so a
  // type-10 cover-in at counter 5 covers floor(206*5/10) = 103px.
  const ctx1 = createRasterContext(240, 400);
  const host1 = createMockRenderer(ctx1);
  host1.paintMapEffect({
    kind: 'coverIn', type: 10, speed: 1, counter: 5, total: 10, step: 20,
    showX: 0, showY: 97, showW: 240, showH: 206,
  });
  assert.deepEqual(ctx1.pixelWrites, [200, 213, 226].map(y => ({ x: 0, y, w: 240, h: 13 })),
    'all three native alpha bands have 13px thickness and exact frontier positions');
  assert.deepEqual([200, 213, 226].map(y => ctx1.getPixel(120, y)),
    [[24, 24, 24], [56, 56, 56], [80, 84, 80]], 'RGB565 /256 alpha 200/140/80');
  assert.deepEqual(ctx1.getPixel(120, 240), [128, 128, 128], 'pixel beyond last band stays untouched');

  // 296-tall map: showH / 15 = Math.floor(296 / 15) = 19px.
  const ctx2 = createRasterContext(240, 400);
  const host2 = createMockRenderer(ctx2);
  host2.paintMapEffect({
    kind: 'coverIn', type: 10, speed: 1, counter: 5, total: 10, step: 29,
    showX: 0, showY: 52, showW: 240, showH: 296,
  });
  assert.deepEqual(ctx2.pixelWrites, [200, 219, 238].map(y => ({ x: 0, y, w: 240, h: 19 })),
    'all three native alpha bands have 19px thickness and exact frontier positions');
  assert.deepEqual([200, 219, 238].map(y => ctx2.getPixel(120, y)),
    [[24, 24, 24], [56, 56, 56], [80, 84, 80]], 'RGB565 /256 alpha 200/140/80');
  assert.deepEqual(ctx2.getPixel(120, 260), [128, 128, 128], 'pixel beyond last band stays untouched');
});

// ---------------------------------------------------------------------------
// 2. Opcode 41 Blind: Counter, Stripe Count, Origin & Timing
// ---------------------------------------------------------------------------

test('Opcode 41 Blind: finishes at type+1, resumes next tick; draws showH/20 stripes from showY', () => {
  // Type 5: counter = 5, runs 5 + 1 = 6 ticks.
  const s = synthSession(synthMap({ funcs: ['', '2905'] }), { 0: { w: 240, h: 206 } });
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'mapEffect');
  const fx = s.snapshot().mapEffect;
  assert.equal(fx.kind, 'blind');
  assert.equal(fx.type, 5);
  assert.equal(fx.counter, 5);
  assert.equal(fx.step, 4); // 20 / 5 = 4
  assertMapEffectCompletion(s, 5);

  // Approved ROP1-B13 (S04-02): drawMap 0x4fd40..0x4fd64 (literal 0x66666667 at
  // 0x5048c) draws trunc(showH/20) stripes and leaves the remainder bare.
  // The port covers every row: Math.ceil(206/20) = 11. At this h=12 step the
  // last stripe is the 6px remainder [0, 297, 240, 6].
  const ctx = createRasterContext(240, 400, [200, 200, 200]);
  const host = createMockRenderer(ctx);
  host.paintMapEffect({
    kind: 'blind', type: 5, mode: 1, counter: 2, total: 5, step: 4,
    showX: 0, showY: 97, showW: 240, showH: 206,
  });
  assert.equal(ctx.fills.length, 11, 'must draw 11 stripes so the 206-tall room is fully covered');
  for (let i = 0; i < 10; i++) {
    assert.deepEqual(
      [ctx.fills[i].x, ctx.fills[i].y, ctx.fills[i].w, ctx.fills[i].h],
      [0, 97 + i * 20, 240, 12],
      `stripe ${i} must start at y=${97 + i * 20}`,
    );
  }
  assert.deepEqual(
    [ctx.fills[10].x, ctx.fills[10].y, ctx.fills[10].w, ctx.fills[10].h],
    [0, 297, 240, 6],
    'last stripe covers the showH%20 remainder',
  );
  // Letterbox bands must remain untouched
  assert.deepEqual(ctx.getPixel(120, 70), [200, 200, 200], 'top letterbox band untouched by blind');
  assert.deepEqual(ctx.getPixel(120, 320), [200, 200, 200], 'bottom letterbox band untouched by blind');
});

// ---------------------------------------------------------------------------
// 3. Opcode 48 Flash: Count+1 Ticks, Final Blink at Counter 0, Show Box Fill
// ---------------------------------------------------------------------------

test('Opcode 48 Flash: finishes at count+1, resumes next tick; even counters including 0 fill show box', () => {
  // 48(203): mode 2 (red), count 3. Native spans 3 + 1 = 4 ticks.
  const s = synthSession(synthMap({ funcs: ['', '30cb'] }), { 0: { w: 240, h: 206 } });
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'mapEffect');
  const fx = s.snapshot().mapEffect;
  assert.equal(fx.kind, 'flash');
  assert.equal(fx.type, 3);
  assert.equal(fx.counter, 3);
  assertMapEffectCompletion(s, 3);

  // Rendering: counter 2 and counter 0 must draw; counter 3 and 1 skip.
  const ctxEven = createRasterContext(240, 400, [100, 100, 100]);
  const hostEven = createMockRenderer(ctxEven);
  hostEven.paintMapEffect({
    kind: 'flash', mode: 1, counter: 0, total: 3,
    showX: 0, showY: 97, showW: 240, showH: 206,
  });
  assert.equal(ctxEven.fills.length, 1, 'counter 0 must draw final blink');
  assert.deepEqual(
    [ctxEven.fills[0].x, ctxEven.fills[0].y, ctxEven.fills[0].w, ctxEven.fills[0].h],
    [0, 97, 240, 206],
    'flash must fill show box (0, 97, 240, 206), not play rect',
  );
  // Check letterbox bands untouched
  assert.deepEqual(ctxEven.getPixel(120, 70), [100, 100, 100]);
  assert.deepEqual(ctxEven.getPixel(120, 320), [100, 100, 100]);

  // Odd counter skips
  const ctxOdd = createRasterContext(240, 400);
  const hostOdd = createMockRenderer(ctxOdd);
  hostOdd.paintMapEffect({
    kind: 'flash', mode: 1, counter: 3, total: 3,
    showX: 0, showY: 97, showW: 240, showH: 206,
  });
  assert.equal(ctxOdd.fills.length, 0, 'odd counter must skip');
});

// ---------------------------------------------------------------------------
// 4. Opcode 44 Screen Alpha: Floor Operand Honoured, No Force-Restart
// ---------------------------------------------------------------------------

test('Opcode 44: honours 5th operand (floor) and stops at floor without fading to 0', () => {
  // 44(0, 50, 50, 61, 155): 2c 00 32 32 3d 9b. Stops at floor 155.
  const s = synthSession(synthMap({ funcs: ['', '2c0032323d9b'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'fade44');
  ticksWhile(s, 'fade44');
  const snap = s.snapshot();
  assert.equal(snap.alpha, 155, 'alpha must settle at floor 155, NOT 0');
  assert.deepEqual(snap.screenColor, { r: 50, g: 50, b: 61 });
});

test('Opcode 44: does not force-restart alpha to 254/1 when chained (monotonically darkens without flashing)', () => {
  // Sequence of two opcode 44s:
  // 1. 44(0, 50, 50, 61, 225): 2c 00 32 32 3d e1 -> stops at 225.
  // 2. 44(0, 50, 50, 61, 185): 2c 00 32 32 3d b9 -> continues from 225 down to 185 without jumping to 254.
  const hex = '2c0032323de1' + '2c0032323db9';
  const s = synthSession(synthMap({ funcs: ['', hex] }));
  s.loadMap(900);
  const alphas = [];
  while (s.snapshot().wait === 'fade44') {
    alphas.push(s.snapshot().alpha);
    s.tick();
  }
  // Approved ROP1-B251 (S09-01): direction 0 starts the disabled -1 at the
  // 254 endpoint, so the first two frames are 254 -> 249 (not -1 -> floor225);
  // the enabled chain is monotonic thereafter.
  assert.deepEqual(alphas.slice(0, 2), [254, 249]);
  // The enabled alphas must be monotonically non-increasing (225 -> ... -> 185).
  // In the old bug, between the two op44s it would jump from 225 back to 254!
  for (let i = 2; i < alphas.length; i++) {
    assert.ok(
      alphas[i] <= alphas[i - 1],
      `chained op44 must monotonically decrease: ${alphas[i - 1]} -> ${alphas[i]} (saw ${alphas.join(',')})`,
    );
  }
  // Check that intermediate 225 was hit and final 185 was reached
  assert.ok(alphas.includes(225), 'must hit intermediate floor 225');
  assert.equal(alphas[alphas.length - 1], 185, 'must settle at final floor 185');
  assert.equal(s.snapshot().alpha, 185);
});

// ---------------------------------------------------------------------------
// 5. Opcode 46: 46(1) Resets Overlay Color to Black, Non-1 Clears
// ---------------------------------------------------------------------------

test('Opcode 46: 46(1) forces screenColor to (0,0,0) and alpha to 0; non-1 clears without error', () => {
  // Set screenColor to red first via op44, then 46(1) must force black.
  const s = synthSession(synthMap({ funcs: ['', '2c00ff000000' + '2e01'] }));
  s.loadMap(900);
  ticksWhile(s, 'fade44');
  s.tick(); // execute 46(1)
  assert.equal(s.snapshot().black, true);
  assert.equal(s.snapshot().alpha, 0);
  assert.deepEqual(s.snapshot().screenColor, { r: 0, g: 0, b: 0 }, '46(1) must reset screenColor to black');

  // Test operand 2 (non-1): native treats as clear (-1) without error.
  const s2 = synthSession(synthMap({ funcs: ['', '2e02'] }));
  s2.loadMap(900);
  s2.tick();
  assert.equal(s2.snapshot().black, false);
  assert.equal(s2.snapshot().alpha, -1);
});

// ---------------------------------------------------------------------------
// 6. Opcode 0 Focus Object: Camera Smooth Scroll Only, NO Iris
// ---------------------------------------------------------------------------

test('Opcode 0: smoothly scrolls camera to object coordinates without creating focus iris or hold', () => {
  // Map 12 chunk 19: 0(85, 66) -> 00 55 42.
  // Native Map_setFocusObject 0x4f3cc calls setSmoothCamera (camera state 1).
  // No iris mask, no hold counter, no persistent spotlight.
  const s = synthSession(synthMap({ funcs: ['', '005542'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'camera', 'wait must be camera, NOT focus');
  assert.equal(s.snapshot().focus, null, 'no focus state machine created');
  ticksWhile(s, 'camera');
  const snap = s.snapshot();
  assert.equal(snap.status, 'done');
  assert.equal(snap.focus, null, 'no persistent spotlight created');
});

// ---------------------------------------------------------------------------
// 7. Opcode 3 Direct Focus: 12 Ticks Total (2 Ticks Camera + 10 Ticks Iris)
// ---------------------------------------------------------------------------

test('Opcode 3 direct mode: runs 2-tick camera delay then 10-tick closing iris to spot (12 ticks total)', () => {
  // 3(1, 100, 60): 03 01 64 00 3c 00.
  const s = synthSession(synthMap({ funcs: ['', '030164003c00'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'focus');
  assert.equal(s.snapshot().focus.phase, 'direct');
  assert.equal(s.snapshot().focus.counter, 2);
  assert.equal(focusRadiusFor(s.snapshot().focus), null, 'phase direct has no iris mask');

  // Tick 1: counter 2 -> 1
  s.tick();
  assert.equal(s.snapshot().focus.phase, 'direct');
  assert.equal(s.snapshot().focus.counter, 1);

  // Tick 2: counter 1 -> 0, promotes to hold with counter 10
  s.tick();
  assert.equal(s.snapshot().focus.phase, 'hold');
  assert.equal(s.snapshot().focus.counter, 10);
  assert.equal(focusRadiusFor(s.snapshot().focus), 260, 'closing iris starts at radius 260');

  // Drain remaining 10 ticks
  let holdTicks = 0;
  while (s.snapshot().wait === 'focus') {
    s.tick();
    holdTicks++;
  }
  assert.equal(holdTicks, 10, 'hold phase must run exactly 10 ticks');
  assert.equal(s.snapshot().focus.phase, 'spot');
  assert.equal(focusRadiusFor(s.snapshot().focus), 60, 'terminal spot has radius 60');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini-exit-loader7.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini-exit-loader7", async () => {
// Independent ARM contract: MiniGame_ExitMiniGame @54234 writes its success
// bit and selects LoadFrame kind7/origin before Finalize. MiniGame_Render
// @54dcc returns without painting; next outer LoadFrame_Process @4d728
// reloads the room. These synthetic scripts exercise the actual VM seam.
const map = (id, miniId) => ({
  id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '370501' },
    { id: 1, hex: `13${miniId.toString(16).padStart(2, '0')}370601` }] },
  strings: { entries: [] },
});
function fixture(miniId = 6, pack = 1) {
  const context = { mapsJson: { maps: [map(105, miniId), map(2, 0)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
    nativeRandom: createPack1NativeRandom() };
  const s = new GameSession(context);
  if (pack !== 1) s.gamePack = { ...s.gamePack, id: pack };
  s.loadMap(105);
  assert.equal(s.inspect(1), true);
  s.tick();
  if (pack === 1) s.tick();
  assert.equal(s.wait, 'minigame');
  assert.deepEqual(s.pendingRequest, { type: 'minigame', id: miniId });
  setSwitchEvent(s.game, 5, 0); // Entry writer proves when reload actually runs.
  s.drainEffects();
  return { s, context };
}
const loader = () => ({ kind: 7, reason: 'minigame-exit', originMapId: 105, targetMapId: 105 });
const boundaries = effects => effects.filter(e => e.type === 'frameBoundary');
function reserve(s, id = 6, outcome = 'failure') {
  const snap = s.resolveMinigame({ id, outcome });
  assert.equal(snap.wait, 'loader'); assert.equal(s.mapId, 105);
  assert.deepEqual(s.pendingLoader, loader());
  assert.equal(s.pendingMapId, null); assert.equal(s.pendingRequest, null);
  assert.deepEqual(s.funcQueue, []); assert.equal(isRoomIdle(snap), false);
}

for (let id = 0; id <= 6; id++) for (const outcome of ['success', 'failure', 'return']) {
  test(`Pack1 mini${id} ${outcome}: ACK reserves origin loader7; next outer tick reloads exactly once`, () => {
    const { s } = fixture(id);
    let entries = 0;
    const enterMap = s.enterMap.bind(s);
    s.enterMap = mapId => { entries += 1; return enterMap(mapId); };
    reserve(s, id, outcome);
    assert.equal(entries, 0);
    assert.equal(getSwitchEvent(s.game, 5), 0, 'origin C0 has not rerun inside ACK');
    assert.equal(getSwitchEvent(s.game, 6), 0, 'discarded old opcode19 tail stays discarded');
    assert.equal(getSwitchEvent(s.game, MINIGAME_SUCCESS_FLAGS[id]), outcome === 'success' ? 1 : 0);
    const retired = s.drainEffects();
    assert.deepEqual(retired, [
      { type: 'minigameResult', mapId: 105, minigameId: id, outcome,
        flagSet: outcome === 'success' ? MINIGAME_SUCCESS_FLAGS[id] : null, originMap: 105 },
      { type: 'frameBoundary', owner: 'loader', phase: 'retired', ...loader() },
    ]);
    const held = s.serialize();
    s.tickNormal(); s.tickSkipping(); s.didRender(); s.setSkipEvent(true);
    assert.deepEqual(s.serialize(), held, 'helpers/paint acknowledgement/NullKey cannot consume loader');
    assert.deepEqual(s.drainEffects(), []);
    assert.throws(() => s.resolveMinigame({ id, outcome }), /not waiting for minigame/);
    s.tick();
    assert.equal(entries, 1); assert.equal(s.pendingLoader, null); assert.equal(s.wait, null);
    assert.equal(getSwitchEvent(s.game, 5), 1);
    assert.equal(getSwitchEvent(s.game, 6), 0);
    const initialized = s.drainEffects();
    assert.deepEqual(boundaries(initialized), [{ type: 'frameBoundary', owner: 'loader', phase: 'initialized',
      ...loader(), destinationRenderOwner: 'room', dialogueReadyAtRenderStart: false }]);
    assert.equal(initialized.filter(e => e.type === 'mapEnter').length, 1);
    assert.ok(initialized.findIndex(e => e.type === 'frameBoundary') < initialized.findIndex(e => e.type === 'mapEnter'));
    s.tick(); assert.equal(entries, 1); assert.deepEqual(boundaries(s.drainEffects()), []);
  });
}

test('mini exit retains scene paint/phase until actual origin initialization', () => {
  const { s } = fixture();
  s.pendingMapId = 2; // Loader8 may retain this old request while a mini runs.
  s.alpha = 210; s.game.titleCounter = 8; s.game.flashlight = true;
  s.effectSprite = { id: 0, seq: 0, frameCount: 4, counter: 2, frame: 2, mode: 1 };
  const retained = { camera: { ...s.camera }, cursor: { ...s.game.cursor }, cursorVisible: s.game.cursorVisible,
    titleCounter: s.game.titleCounter, alpha: s.alpha, effectSprite: { ...s.effectSprite } };
  reserve(s);
  assert.deepEqual({ camera: s.camera, cursor: s.game.cursor, cursorVisible: s.game.cursorVisible,
    titleCounter: s.game.titleCounter, alpha: s.alpha, effectSprite: s.effectSprite }, retained);
  s.didRender(); assert.equal(s.effectSprite.counter, 2); assert.equal(s.game.titleCounter, 8);
  s.tick(); assert.equal(s.alpha, -1); assert.equal(s.effectSprite, null);
  assert.equal(s.game.titleCounter, null); assert.equal(s.game.flashlight, false);
});

test('debug save roundtrip copies strict mini-exit loader and consumes only the restored owner', () => {
  const { s, context } = fixture(); reserve(s); s.drainEffects();
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  const payload = s.serialize(), snap = s.snapshot(); snap.pendingLoader.targetMapId = 2;
  assert.equal(s.pendingLoader.targetMapId, 105);
  const restored = GameSession.deserialize(payload, context);
  assert.deepEqual(restored.serialize(), payload); assert.notEqual(restored.pendingLoader, payload.pendingLoader);
  restored.tick(); assert.equal(restored.pendingLoader, null); assert.equal(restored.wait, null);
  assert.equal(s.wait, 'loader'); assert.equal(getSwitchEvent(s.game, 5), 0);
});

for (const [name, corrupt] of [
  ['missing reservation', p => { delete p.pendingLoader; }],
  ['different known destination', p => { p.pendingLoader.targetMapId = 2; }],
  ['unknown destination', p => { p.pendingLoader.targetMapId = 404; }],
  ['string destination', p => { p.pendingLoader.targetMapId = '105'; }],
  ['different origin', p => { p.pendingLoader.originMapId = 2; }],
  ['stale map', p => { p.mapId = 2; }],
  ['kind8 mixture', p => { p.pendingLoader.kind = 8; }],
  ['unknown reason', p => { p.pendingLoader.reason = 'mini'; }],
  ['extra miniId', p => { p.pendingLoader.miniId = 6; }],
  ['extra outcome', p => { p.pendingLoader.outcome = 'success'; }],
  ['old pending map', p => { p.pendingMapId = 2; }],
  ['live request', p => { p.pendingRequest = { type: 'minigame', id: 6 }; }],
  ['old script tail', p => { p.funcQueue = [{ id: 1, pc: 0 }]; }],
  ['skip flag', p => { p.skipping = true; }],
  ['dialogue', p => { p.dialogue = { textId: 0 }; }],
  ['popup', p => { p.popup = { id: 1 }; }],
  ['choice', p => { p.select = { id: 'old' }; }],
  ['yield action', p => { p.yieldTo = { op: 19, id: 6 }; }],
  ['delay counter', p => { p.delayTicks = 1; }],
]) test(`mini-exit debug restore fails closed on ${name}`, () => {
  const { s, context } = fixture(); reserve(s);
  const payload = s.serialize(); corrupt(payload);
  assert.throws(() => GameSession.deserialize(payload, context));
});

for (const corrupt of [s => { s.pendingLoader.targetMapId = 2; }, s => { s.mapId = 2; },
  s => { s.pendingLoader.miniId = 6; }, s => { s.pendingMapId = 2; }, s => { s.pendingLoader = null; }]) {
  test('malformed live mini-exit loader fails before initialization and cannot be saved', () => {
    const { s } = fixture(); reserve(s); s.drainEffects(); corrupt(s);
    assert.throws(() => s.serialize()); assert.throws(() => s.tick());
    assert.equal(getSwitchEvent(s.game, 5), 0); assert.deepEqual(s.drainEffects(), []);
  });
}

test('invalid ACKs leave the actual mini, flags and effects untouched', () => {
  const { s } = fixture();
  const before = s.serialize();
  for (const result of [null, { id: 5, outcome: 'success' }, { id: '6', outcome: 'success' },
    { id: 6, outcome: 'cheat' }, { id: 6, outcome: null }]) {
    assert.throws(() => s.resolveMinigame(result));
    assert.deepEqual(s.serialize(), before); assert.deepEqual(s.drainEffects(), []);
  }
});

test('failure reload can reenter the same mini without replaying the abandoned event tail', () => {
  const { s } = fixture(); reserve(s); s.tick(); s.drainEffects();
  assert.equal(s.inspect(1), true); s.tick(); s.tick();
  assert.deepEqual(s.pendingRequest, { type: 'minigame', id: 6 });
  assert.equal(s.wait, 'minigame'); assert.equal(getSwitchEvent(s.game, 6), 0);
  reserve(s, 6, 'success'); s.tick();
  assert.equal(getSwitchEvent(s.game, 109), 1); assert.equal(getSwitchEvent(s.game, 6), 0);
});

test('explicit cancellation or new map entry invalidates old exit reservation without consuming it', () => {
  for (const reset of [s => s.startNewGame(), s => s.enterMap(2), s => s.endEventToIdle()]) {
    const { s } = fixture(); reserve(s); s.drainEffects();
    assert.throws(() => s.loadMap(2), /busy/); assert.throws(() => s.returnToMenu(), /pending loader/);
    reset(s); assert.equal(s.pendingLoader, null);
    assert.equal(boundaries(s.drainEffects()).some(e => e.phase === 'initialized'), false);
  }
});

test('timeout keeps the separate gameover9 host request and never reserves origin loader7', () => {
  const { s } = fixture();
  s.resolveMinigame({ id: 6, outcome: 'timeout' });
  assert.equal(s.wait, 'gameover'); assert.deepEqual(s.pendingRequest, { type: 'gameover', id: 0 });
  assert.equal(s.pendingLoader, null); assert.equal(getSwitchEvent(s.game, 110), 1);
  assert.equal(getSwitchEvent(s.game, 109), 0); assert.deepEqual(s.game.timer, { minutes: 0, running: false });
  assert.deepEqual(boundaries(s.drainEffects()), []);
});

for (const pack of [2, 3, 4]) test(`shared Pack${pack} canary retains immediate origin reload`, () => {
  const { s } = fixture(0, pack);
  s.resolveMinigame({ id: 0, outcome: 'success' });
  assert.equal(s.wait, null); assert.equal(getSwitchEvent(s.game, 5), 1);
  // Pack 2's own RoP2GameSession owns its LoadFrame slot directly via vm-core;
  // Pack 1's GameSession carries no dead Pack-2 pendingLoader branching.
  assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), false);
  const effects = s.drainEffects();
  assert.equal(effects.filter(e => e.type === 'mapEnter').length, 1); assert.deepEqual(boundaries(effects), []);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini-loader-owner.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini-loader-owner", async () => {
// ARM-derived owner stages, not a synthetic claim of full guest parity:
// EventMgr_tickEvent op19 @395e4 -> LoadMini/TimerPause/loadWhat8,
// endEvent(0) @395ec -> initTextBox, current Render returns with no paint;
// NEXT outer Process @4d7ec -> LoadRes/Initialize -> MiniGame Render.
const map = (id, code) => ({ id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: code }] },
  strings: { entries: [] } });
function fixture(id = 0, { code = `13${id.toString(16).padStart(2, '0')}370601`, pack = 1 } = {}) {
  const context = { mapsJson: { maps: [map(105, code), map(2, '')] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } }, nativeRandom: createPack1NativeRandom() };
  const s = new GameSession(context);
  if (pack !== 1) s.gamePack = { ...s.gamePack, id: pack }; // shared VM scope canary, not another APK
  s.loadMap(105); s.drainEffects();
  return { s, context };
}
const loader = id => ({ kind: 8, reason: 'event-minigame', originMapId: 105, miniId: id });
const boundary = effects => effects.filter(e => e.type === 'frameBoundary');
function reserve(s, id) {
  assert.equal(s.wait, 'yieldTo'); s.tick();
  assert.equal(s.wait, 'loader'); assert.deepEqual(s.pendingLoader, loader(id));
  assert.equal(s.pendingRequest, null); assert.equal(s.skipping, false);
  assert.deepEqual(s.funcQueue, []); assert.equal(isRoomIdle(s.snapshot()), false);
}

for (let id = 0; id <= 6; id++) {
  for (const skip of [false, true]) test(`Pack1 mini${id} ${skip ? 'skip' : 'normal'} reserves loader8 and only next public tick initializes once`, () => {
    const { s } = fixture(id); if (skip) s.setSkipEvent(true);
    reserve(s, id);
    const retired = s.drainEffects();
    assert.deepEqual(boundary(retired), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...loader(id) }]);
    assert.equal(retired.some(e => e.type === 'minigame' || e.type === 'mapEnter'), false);
    const held = s.serialize();
    s.tickNormal(); s.tickSkipping(); s.didRender(); s.setSkipEvent(true);
    assert.deepEqual(s.serialize(), held, 'helpers/paint acknowledgement/NullKey cannot consume or alter loader');
    assert.deepEqual(s.drainEffects(), []);
    s.tick();
    assert.equal(s.wait, 'minigame'); assert.equal(s.pendingLoader, null);
    assert.deepEqual(s.pendingRequest, { type: 'minigame', id }); assert.equal(s.mapId, 105);
    assert.deepEqual(boundary(s.drainEffects()), [{ type: 'frameBoundary', owner: 'loader', phase: 'initialized',
      ...loader(id), destinationRenderOwner: 'minigame', dialogueReadyAtRenderStart: false }]);
    assert.equal((s.game.eventBytes[0] ?? 0) & (1 << 6), 0, 'old opcode19 tail remains discarded');
    const ready = s.serialize(); s.tick(); s.tickNormal(); s.tickSkipping();
    assert.deepEqual(s.serialize(), ready); assert.deepEqual(s.drainEffects(), []);
  });
}

test('loader8 holds sprite/title paint state and original cursor, overlay, and pending map', () => {
  const { s } = fixture(4, { code: '19021304370601' });
  assert.equal(s.wait, 'yield'); s.tick(); assert.equal(s.wait, 'yieldTo');
  assert.equal(s.pendingMapId, 2);
  s.alpha = 210; s.effectSprite = { id: 0, seq: 0, frameCount: 4, counter: 2, frame: 2, mode: 1 };
  s.game.titleCounter = 8;
  const cursor = s.game.cursorVisible;
  reserve(s, 4); s.drainEffects();
  assert.equal(s.pendingMapId, 2); assert.equal(s.alpha, 210); assert.equal(s.game.cursorVisible, cursor);
  s.didRender(); assert.equal(s.effectSprite.counter, 2); assert.equal(s.game.titleCounter, 8);
  s.tick(); assert.equal(s.pendingMapId, 2); assert.equal(s.alpha, 210);
});

test('strict debug continuation restores independent loader8; checkpoint slot export stays forbidden', () => {
  const { s, context } = fixture(6); reserve(s, 6); s.drainEffects();
  const payload = s.serialize(), copy = s.snapshot(); copy.pendingLoader.miniId = 0;
  assert.equal(s.pendingLoader.miniId, 6);
  const restored = GameSession.deserialize(payload, context);
  assert.deepEqual(restored.serialize(), payload); assert.notEqual(restored.pendingLoader, payload.pendingLoader);
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  const fork = forkSession(s); assert.equal(stateKey(fork), stateKey(s));
  assert.notEqual(fork.pendingLoader, s.pendingLoader);
  restored.tick(); assert.deepEqual(restored.pendingRequest, { type: 'minigame', id: 6 });
  assert.equal(s.wait, 'loader', 'restoring another continuation cannot consume original owner');
});

for (const [name, corrupt] of [
  ['absent payload', p => { delete p.pendingLoader; }],
  ['mini ID7', p => { p.pendingLoader.miniId = 7; }],
  ['negative mini', p => { p.pendingLoader.miniId = -1; }],
  ['fraction mini', p => { p.pendingLoader.miniId = 1.5; }],
  ['string mini', p => { p.pendingLoader.miniId = '0'; }],
  ['extra phase', p => { p.pendingLoader.frame = 1; }],
  ['map-loader mixture', p => { p.pendingLoader.targetMapId = 2; }],
  ['wrong kind', p => { p.pendingLoader.kind = 7; }],
  ['wrong reason', p => { p.pendingLoader.reason = 'event-map'; }],
  ['wrong origin', p => { p.pendingLoader.originMapId = 2; }],
  ['live request', p => { p.pendingRequest = { type: 'minigame', id: 0 }; }],
  ['live dialogue', p => { p.dialogue = { textId: 0 }; }],
  ['queue not drained', p => { p.funcQueue = [{ id: 1, pc: 0 }]; }],
  ['skip carried', p => { p.skipping = true; }],
  ['leftover yield action', p => { p.yieldTo = { op: 19, id: 0 }; }],
  ['unknown retained map', p => { p.pendingMapId = 404; }],
]) test(`loader8 restore fails closed on ${name}`, () => {
  const { s, context } = fixture(); reserve(s, 0);
  const payload = s.serialize(); corrupt(payload);
  assert.throws(() => GameSession.deserialize(payload, context));
});

for (const corrupt of [s => { s.pendingLoader.miniId = 7; }, s => { s.mapId = 2; },
  s => { s.pendingRequest = { type: 'minigame', id: 0 }; }, s => { s.pendingLoader = null; }]) {
  test('malformed live loader fails before initialization/effects and cannot be serialized', () => {
    const { s } = fixture(); reserve(s, 0); s.drainEffects(); corrupt(s);
    assert.throws(() => s.serialize()); assert.throws(() => s.tick());
    assert.equal(s.wait, 'loader'); assert.deepEqual(s.drainEffects(), []);
  });
}

test('new-game, explicit map entry and event cancellation discard the pending loader without initializing', () => {
  for (const reset of [s => s.startNewGame(), s => s.enterMap(2), s => s.endEventToIdle()]) {
    const { s } = fixture(); reserve(s, 0); s.drainEffects();
    assert.throws(() => s.loadMap(2), /busy/);
    assert.throws(() => s.returnToMenu(), /pending loader/);
    assert.throws(() => s.resolveMinigame({ id: 0, outcome: 'success' }), /not waiting/);
    reset(s); assert.equal(s.pendingLoader, null);
    assert.equal(s.drainEffects().some(e => e.type === 'frameBoundary' && e.phase === 'initialized'), false);
  }
});

for (const id of [-1, 7, 1.5, NaN]) test(`invalid opcode19 ID ${String(id)} fails before reservation`, () => {
  const { s } = fixture();
  assert.throws(() => s.fireYieldAction({ op: 19, id }));
  assert.equal(s.pendingLoader, null); assert.equal(s.pendingRequest, null); assert.deepEqual(s.drainEffects(), []);
});

for (const pack of [2, 3]) test(`shared Pack${pack} control retains immediate existing mini handoff; no Pack1 loader state`, () => {
  const { s } = fixture(0, { pack }); s.tick();
  assert.equal(s.wait, 'minigame'); assert.deepEqual(s.pendingRequest, { type: 'minigame', id: 0 });
  assert.deepEqual(boundary(s.drainEffects()), []);
  // Pack 2's own RoP2GameSession owns its LoadFrame slot directly via vm-core;
  // Pack 1's GameSession carries no dead Pack-2 pendingLoader branching.
  assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini-timer-paint-tail.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini-timer-paint-tail", async () => {
/** Actual mounted view/native timer painter, with the existing controlled DOM.
 * No original CPU, physical browser/display or naturally earned route claim.
 */

const shim = extractDomHarness(readFileSync(new URL('./minigames-view.test.js', __TESTS_URL), 'utf8'));
const makeSupport = () => vm.runInNewContext(`${shim.source}\n({El,makeDom,clock,byClass})`, { Uint8ClampedArray });
const settleImports = () => new Promise(resolve => setImmediate(resolve));

function fixture(t, { id = 1, remaining = 0, stripPresent = true, stripShape = [107, 11],
  contextPresent = true, workerGlobal = false, observer = null, observe = true, throwDigit = false } = {}) {
  const support = makeSupport();
  const dom = support.makeDom({ rasterSources: new Map(), imageDims: new Map() });
  const old = new Map(['document', 'window', 'Image', 'importScripts'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  Object.assign(globalThis, { document: dom.document, window: dom.window, Image: dom.FakeImage });
  if (workerGlobal) globalThis.importScripts = () => {};
  else delete globalThis.importScripts;
  const clock = support.clock(), calls = [], receipts = [], pauses = [], effects = [], exits = [];
  const create = dom.document.createElement;
  let strip, handle, provided = remaining;
  dom.document.createElement = tag => {
    const el = create(tag);
    if (tag === 'canvas') {
      const getContext = el.getContext.bind(el);
      el.getContext = kind => {
        if (!contextPresent) return null;
        const ctx = getContext(kind);
        if (!ctx || ctx.__timerInstrumented) return ctx;
        ctx.__timerInstrumented = true;
        ctx.canvas = el;
        const drawImage = ctx.drawImage;
        ctx.drawImage = (...args) => {
          calls.push({ kind: 'drawImage', canvas: el, args });
          if (throwDigit && args[0] === strip) throw new Error('controlled digit draw failure');
          return drawImage.apply(ctx, args);
        };
        ctx.fillRect = (...args) => calls.push({ kind: 'fillRect', canvas: el, args });
        ctx.fillText = (...args) => calls.push({ kind: 'fillText', canvas: el, args });
        return ctx;
      };
    }
    return el;
  };
  strip = dom.document.createElement('canvas');
  [strip.width, strip.height] = stripShape;
  const session = new MiniGameSession({ id });
  const container = new support.El('div');
  let providerCalls = 0;
  handle = mountMiniGame(container, { session, now: clock.now, scheduler: clock.scheduler,
    assets: { timerStrip: () => stripPresent ? strip : null },
    timerRemainingMs: () => { providerCalls++; return provided; },
    onTimerPause: x => pauses.push(x), onEffects: x => effects.push(...x), onExit: x => exits.push(x),
    onTimerPaint: observe ? receipt => {
      calls.push({ kind: 'receipt', receipt });
      receipts.push(receipt);
      return observer?.(receipt, handle);
    } : undefined,
  });
  t.after(() => {
    handle.destroy();
    for (const [k, descriptor] of old) {
      if (descriptor) Object.defineProperty(globalThis, k, descriptor);
      else delete globalThis[k];
    }
  });
  return { handle, session, clock, calls, receipts, strip, pauses, effects, exits, container,
    flushImages: () => dom.flushImages(),
    setRemaining: value => { provided = value; }, providerCalls: () => providerCalls,
    clear: () => { calls.length = 0; receipts.length = 0; } };
}

function assertActualTail(f, receipt, index) {
  assert.equal(receipt.remainingMs, 0);
  assert.equal(receipt.strip, f.strip);
  assert.equal(receipt.stripReady, true);
  assert.equal(receipt.session, f.session);
  assert.equal(receipt.snapshot.id, f.session.id);
  assert.equal(receipt.snapshot.popup, 0);
  assert.ok(receipt.canvas && receipt.canvas.tagName === 'CANVAS');
  const before = f.calls.slice(Math.max(0, index - 8), index);
  assert.equal(before.length, 8);
  const expected = timerDigitDraws(0);
  before.forEach((call, n) => {
    assert.equal(call.kind, 'drawImage');
    assert.equal(call.canvas, receipt.canvas);
    assert.equal(call.args[0], f.strip);
    assert.deepEqual(call.args.slice(1), [expected[n].srcX, 0, 9, 11, expected[n].x, 6, 9, 11]);
  });
}

test('native timer-tail: all seven actual view families notify after eight digit draws with exact objects', async t => {
  for (let id = 0; id <= 6; id++) {
    await t.test(`ID${id}`, async t => {
      const f = fixture(t, { id });
      // Ready injected art has its native painter on the first synchronous
      // update; actual host cold-art readiness is covered separately.
      assert.ok(f.receipts.length >= 1);
      f.calls.forEach((call, i) => { if (call.kind === 'receipt') assertActualTail(f, call.receipt, i); });
      await settleImports();
      f.clear();
      const before = f.session.snapshot(), pending = f.clock.scheduler.pending(), pauses = [...f.pauses];
      f.handle.controller.sync();
      assert.ok(f.receipts.length >= 1);
      f.calls.forEach((call, i) => { if (call.kind === 'receipt') assertActualTail(f, call.receipt, i); });
      assert.deepEqual(f.session.snapshot(), before, 'passive receipt cannot service the session');
      assert.equal(f.clock.scheduler.pending(), pending, 'no extra scheduled frame');
      assert.deepEqual(f.pauses, pauses, 'no new timer pause transition');
      assert.deepEqual(f.effects, []);
      assert.deepEqual(f.exits, []);
    });
  }
});

test('native timer-tail: null/disabled values, image/context absence and malformed strips emit no receipt', async t => {
  const controls = [
    ['null remaining', { remaining: null }], ['undefined remaining', { remaining: undefined }],
    ['NaN remaining', { remaining: NaN }], ['infinite remaining', { remaining: Infinity }],
    ['missing image', { stripPresent: false }], ['wrong image dimensions', { stripShape: [106, 11] }],
    ['null context', { contextPresent: false }],
    ['failed actual digit draw', { throwDigit: true }],
  ];
  for (const [name, options] of controls) await t.test(name, async t => {
    const f = fixture(t, options);
    if (Object.hasOwn(options, 'remaining')) f.setRemaining(options.remaining);
    await settleImports();
    f.clear();
    const before = f.session.snapshot();
    f.handle.controller.sync();
    assert.equal(f.receipts.length, 0);
    assert.deepEqual(f.session.snapshot(), before);
    assert.deepEqual(f.exits, []);
  });
});

test('native timer-tail: an importScripts global cannot disable the statically available painter', t => {
  const f = fixture(t, { workerGlobal: true });
  assert.ok(f.receipts.length >= 1);
  f.calls.forEach((call, i) => { if (call.kind === 'receipt') assertActualTail(f, call.receipt, i); });
});

test('native timer-tail: raw fractional/negative remaining is captured exactly, never host-clamped', async t => {
  const f = fixture(t, { remaining: -0.5 });
  await settleImports();
  f.clear();
  f.handle.controller.sync();
  assert.ok(f.receipts.length > 0);
  assert.ok(f.receipts.every(x => x.remainingMs === -0.5));
  f.setRemaining(1234.75);
  f.clear();
  f.handle.controller.sync();
  assert.ok(f.receipts.every(x => x.remainingMs === 1234.75));
});

test('Approved ROP1-B26 (S09-V01): puzzle timer paints all eight digits at 00:00.00 on overdue frames', async t => {
  // GameFrame_drawTimer 0x3d240 clamped remainingMs to 0 under ROP1-B26.
  const f = fixture(t, { id: 2, remaining: -1000 });
  await settleImports();
  f.clear();
  f.handle.controller.sync();
  assert.ok(f.receipts.length > 0);
  assert.ok(f.receipts.every(receipt => receipt.remainingMs === -1000));
  const digits = f.calls.filter(call => call.kind === 'drawImage' && call.args[0] === f.strip);
  assert.equal(digits.length, 8);
  assert.deepEqual(digits.map(call => call.args[5]), [178, 187, 196, 199, 208, 217, 222, 231]);
  const receiptIndex = f.calls.findIndex(call => call.kind === 'receipt');
  assert.ok(f.calls.indexOf(digits.at(-1)) < receiptIndex);
});

test('native timer-tail: callback destroy stops ID0 shared follow-up paints and scheduled didRender service', async t => {
  let armed = false;
  const f = fixture(t, { id: 0, observer: (_receipt, handle) => { if (armed) { handle.destroy(); return true; } } });
  await settleImports();
  let didRender = 0, ticks = 0;
  const render = f.session.didRender.bind(f.session), tick = f.session.tick.bind(f.session);
  f.session.didRender = (...args) => { didRender++; return render(...args); };
  f.session.tick = (...args) => { ticks++; return tick(...args); };
  armed = true;
  f.clear();
  f.clock.advance(55, 55);
  assert.equal(ticks, 1, 'the existing scheduled Process happens once');
  assert.equal(didRender, 0, 'no ACK service after destroyed paint tail');
  assert.equal(f.receipts.length, 1);
  assert.equal(f.calls.at(-1).kind, 'receipt', 'no shared popup/timer paint after consumption');
  assert.equal(f.clock.scheduler.pending(), 0);
  assert.equal(f.handle.controller.destroyed, true);
  assert.equal(f.container.children.length, 0);
  assert.deepEqual(f.effects, []);
  assert.deepEqual(f.exits, []);
});

test('native timer-tail: explicit true consumes a sync update without duplicate ID0 timer paint', async t => {
  let armed = false;
  const f = fixture(t, { id: 0, observer: () => armed ? true : undefined });
  await settleImports();
  armed = true;
  f.clear();
  const before = f.session.snapshot();
  f.handle.controller.sync();
  assert.equal(f.receipts.length, 1);
  assert.equal(f.calls.at(-1).kind, 'receipt');
  assert.deepEqual(f.session.snapshot(), before);
  assert.deepEqual(f.effects, []);
  assert.deepEqual(f.exits, []);
});

test('native timer-tail: input paint destruction does not forward pause/finish callbacks afterwards', async t => {
  let armed = false;
  const f = fixture(t, { observer: (_receipt, handle) => { if (armed) { handle.destroy(); return true; } } });
  await settleImports();
  armed = true;
  f.clear();
  const pauses = [...f.pauses];
  f.handle.controller.confirm();
  assert.equal(f.session.snapshot().popup, -1, 'the original input itself is retained');
  assert.equal(f.receipts.length, 1);
  assert.equal(f.calls.at(-1).kind, 'receipt');
  assert.deepEqual(f.pauses, pauses, 'no post-paint resume on destroyed owner');
  assert.equal(f.clock.scheduler.pending(), 0);
  assert.deepEqual(f.exits, []);
});

test('native timer-tail: a destroyed view ignores late art resolution and later sync without receipt/paint', async t => {
  const f = fixture(t);
  f.handle.destroy();
  f.clear();
  await settleImports();
  f.flushImages();
  await settleImports();
  assert.equal(f.handle.controller.sync(), null);
  assert.equal(f.receipts.length, 0);
  assert.equal(f.calls.length, 0);
  assert.equal(f.clock.scheduler.pending(), 0);
});

test('native timer-tail: host-inactive paint is disabled without reading timer or emitting a receipt', async t => {
  const f = fixture(t);
  await settleImports();
  f.handle.controller.setActive(false);
  f.clear();
  const reads = f.providerCalls(), before = f.session.snapshot();
  f.handle.controller.sync();
  assert.equal(f.calls.length, 0);
  assert.equal(f.receipts.length, 0);
  assert.equal(f.providerCalls(), reads);
  assert.deepEqual(f.session.snapshot(), before);
  assert.equal(f.clock.scheduler.pending(), 0);
});

test('native timer-tail: observer error propagates without fallback or ACK service', async t => {
  let armed = false;
  const f = fixture(t, { observer: () => { if (armed) throw new Error('controlled observer failure'); } });
  await settleImports();
  let didRender = 0;
  f.session.didRender = () => { didRender++; };
  armed = true;
  f.clear();
  assert.throws(() => f.clock.advance(55, 55), /controlled observer failure/);
  assert.equal(f.receipts.length, 1);
  assert.equal(f.calls.at(-1).kind, 'receipt');
  assert.equal(didRender, 0);
  assert.equal(f.clock.scheduler.pending(), 0);
});

test('native timer-tail: absent vs passive observer preserves final outcome paints/callbacks and does not notify retired owner', async t => {
  // MiniGame_Render 0x54e34 copies its current surface; ID0 branches at 0x55280
  // to the tail at 0x55000..0x55038, calling GameFrame_drawTimer(1) 0x3d240 once.
  // ID0 owns only its persistent wall canvas; no detached-frame repaint occurs.
  // Result popup seeds are narrow legacy lifecycle controls, not solved-game evidence.
  const controls = [
    { outcome: 'success', id: 0, prepare: s => { s.popup = 2; }, finish: c => c.confirm() },
    { outcome: 'failure', id: 0, prepare: s => { s.popup = 3; }, finish: c => c.confirm() },
    { outcome: 'return', id: 3, prepare: s => { s.popup = -1; }, finish: c => c.exit() },
    { outcome: 'timeout', id: 0, prepare: s => { s.popup = -1; }, finish: c => c.timeout() },
  ];
  for (const control of controls) {
    let baseline;
    for (const observe of [false, true]) await t.test(`${control.outcome}/${observe ? 'passive' : 'absent'}`, async t => {
      const f = fixture(t, { id: control.id, observe, remaining: 1234 });
      await settleImports();
      const ownedCanvas = f.handle.currentCanvas();
      assert.ok(ownedCanvas && ownedCanvas.tagName === 'CANVAS');
      control.prepare(f.session);
      f.handle.controller.sync();
      f.clear();
      control.finish(f.handle.controller);
      const digits = f.calls.filter(x => x.kind === 'drawImage' && x.args[0] === f.strip);
      const projection = { outcome: f.exits[0]?.outcome, exits: f.exits.length,
        draws: digits.map(x => x.args.slice(1)), snapshot: f.session.snapshot(),
        pauses: f.pauses, effects: f.effects, pending: f.clock.scheduler.pending() };
      assert.equal(projection.outcome, control.outcome);
      assert.equal(projection.exits, 1);
      assert.equal(projection.pending, 0);
      if (control.id === 0) {
        assert.equal(digits.length, 8, 'exact single-tail digit draw count for ID0');
      } else {
        assert.equal(digits.length, 16, 'legacy retired final paint digit count for ID3');
      }
      assert.ok(digits.every(x => x.canvas === ownedCanvas), 'no detached-frame timer draws');
      if (!observe) baseline = projection;
      else {
        assert.deepEqual(projection, baseline, 'observer presence cannot alter legacy final paint/result');
        if (control.id === 0) {
          assert.equal(f.receipts.length, 1, 'exactly one receipt when observed for ID0');
        }
        const retirementReceiptIndex = f.calls.findIndex(
          x => x.kind === 'receipt'
            && x.receipt.canvas === ownedCanvas
            && x.receipt.snapshot?.result?.outcome === control.outcome
        );
        assert.ok(retirementReceiptIndex >= 0, 'retirement receipt identified by outcome marker on owned canvas');
        assert.equal(f.calls[retirementReceiptIndex].receipt.canvas, ownedCanvas, 'receipt identifies owned canvas');
        const afterReceipt = f.calls.slice(retirementReceiptIndex + 1);
        assert.ok(!afterReceipt.some(x => x.kind === 'receipt'), 'retired owner does not emit another receipt');
        if (control.id === 0) {
          assert.equal(afterReceipt.length, 0, 'no repaint or receipt after ID0 retirement');
        } else {
          assert.ok(afterReceipt.some(x => x.kind === 'drawImage' && x.args[0] === f.strip),
            'legacy non-ID0 retired final paint remains, but it does not emit another live-owner receipt');
        }
      }
      assert.throws(() => f.handle.controller.confirm(), /session complete/);
    });
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini1-cooling-zero.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini1-cooling-zero", async () => {
// Session regression for the input-earned original pointer hold/release trace:
// scratch/rop1-audit-results/mini1-pointer-master-19dc76c-20261003-v1/native.json
// SHA256 f1b112c06c15a9724ec5c0f0b4f3a273044ac75cb36bc8ed8d29d8a9cc283187.
// MiniGame_Process 0x53ee4..0x53ef8 clears exhausted heat and release time.
// This unit check does not itself execute the original APK or mounted view.
test('ID1 cooling to zero clears its release timestamp without clearing other cold cells', () => {
  const session = new MiniGameSession({ id: 1 });
  const render = now => { session.tick(now); session.didRender(); };
  session.didRender(); session.dispatch({ type: 'confirm' }); render(50);
  session.dispatch({ type: 'release', atMs: 50, keyRelease: true });
  session.dispatch({ type: 'press', index: 1, atMs: 75 });
  for (const now of [175, 275, 375, 475, 476, 575]) render(now);
  assert.equal(session.snapshot().heat[1], 500);
  assert.equal(session.snapshot().stages[1], 0);
  session.dispatch({ type: 'release', atMs: 600 });
  for (let now = 850; now <= 3350; now += 250) render(now);
  render(3599);
  assert.equal(session.snapshot().releasedAt[1], 600);
  assert.equal(session.snapshot().decayDelay[1], 3000);
  render(3600);
  assert.equal(session.snapshot().heat[1], 500, 'grace boundary does not cool');
  assert.equal(session.snapshot().releasedAt[1], 3600);
  assert.equal(session.snapshot().decayDelay[1], 0);
  render(3601);
  assert.equal(session.snapshot().heat[1], 499);
  assert.equal(session.snapshot().stages[1], -1);
  render(3850); render(4100);
  assert.equal(session.snapshot().heat[1], 0);
  assert.equal(session.snapshot().releasedAt[1], null, 'ARM clears the exhausted release stamp');
  render(4150);
  assert.equal(session.snapshot().releasedAt[1], null, 'later cold frames preserve the clear state');
  assert.equal(session.snapshot().releasedAt[0], null, 'OK release with no hold does not stamp another cell');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini1-render-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini1-render-input", async () => {
      const createMiniGameController = __imp_0_createMiniGameController;
// Synthetic controller/session regressions for the saved ID1 mixed-input
// callback mismatch. They do not replace the actual APK/app replay.

const key = digit => ({ key: String(digit), code: `Digit${digit}`, repeat: false });
const enter = { key: 'Enter', code: 'Enter', repeat: false };
function fixture({ native = true, popup = false } = {}) {
  const session = new MiniGameSession({ id: 1 });
  if (!popup) session.dispatch({ type: 'confirm' });
  let time = 100105, serial = 0;
  const paints = [];
  const controller = createMiniGameController(session, {
    nativeDryerInput: native, autoStart: false, now: () => time,
    scheduler: { requestFrame: () => ++serial, cancelFrame() {} },
    onPaint: (snapshot, options) => paints.push({ snapshot, options }),
  });
  return { session, controller, paints,
    frame(ms = 55) { time += ms; controller.step(); },
  };
}

test('Pack1 right key callback reserves selection until the next scheduled Render', () => {
  const h = fixture(), before = h.session.snapshot(), paints = h.paints.length;
  h.controller.routeKeyEvent(key(6));
  assert.deepEqual(h.session.snapshot(), before, 'native key54 callback leaves selected=0 and all dry data unchanged');
  assert.equal(h.paints.length, paints, 'callback must not draw');
  h.frame();
  assert.equal(h.session.selected, 1);
  assert.deepEqual(h.session.heat, [0, 0, 0, 0, 0, 0]);
});

test('the first direction owns the key slot when an opposed key arrives before Render', () => {
  const h = fixture();
  h.controller.routeKeyEvent(key(6));
  h.controller.routeKeyEvent(key(4));
  h.frame();
  assert.equal(h.session.selected, 1, 'original latch54 rejects later52, then applies right once');
  h.frame();
  assert.equal(h.session.selected, 1, 'non-OK direction is cleared after its Render');
});

test('a different key release leaves a reserved direction for the next Render', () => {
  // Approved ROP1-B97 (S13-02): MiniGame_KeyReleased 0x53f5c used to drop
  // key 6 when key 4 went up. Only the latched key's own UP clears it.
  const h = fixture();
  h.controller.routeKeyEvent(key(6));
  h.controller.routeKeyUp(key(4));
  assert.equal(h.controller._pendingNativeKey.key, '6');
  h.frame();
  assert.equal(h.session.selected, 1);
  assert.deepEqual(h.session.decayDelay, [0, 0, 0, 0, 0, 0], 'a mismatched release does not stamp OK grace');
  h.controller.routeKeyEvent(key(6));
  h.controller.routeKeyUp(key(6));
  // Approved ROP1-B224 (S13-01): MiniGame_KeyReleased 0x53f60 cleared the
  // APK latch, but the improved port keeps this unconsumed active Dry move
  // until the next Render instead of dropping it before Render.
  assert.equal(h.controller._pendingNativeKey?.key, '6');
  assert.equal(h.controller._pendingNativeKeyReleased, true);
  h.frame();
  assert.equal(h.session.selected, 1);
  assert.equal(h.controller._pendingNativeKey, null, 'the Render consumed the released move');
});

test('a later opposite direction gets its own following Render, not the callback', () => {
  const h = fixture();
  h.controller.routeKeyEvent(key(6)); h.frame(); h.controller.routeKeyUp(key(6));
  assert.equal(h.session.selected, 1);
  h.controller.routeKeyEvent(key(4));
  assert.equal(h.session.selected, 1);
  h.frame();
  assert.equal(h.session.selected, 0);
});

test('pointer cell selection is immediate but cannot replace a pending first direction', () => {
  const h = fixture();
  h.controller.routeKeyEvent(key(6));
  h.controller.press(2); // Native point119,175 immediately selects cell2.
  assert.equal(h.session.selected, 2);
  h.controller.press(3); // Native point120,175 immediately selects cell3.
  assert.equal(h.session.selected, 3);
  assert.equal(h.session.holding, null, 'pointer-synthesized OK cannot bypass the direction latch');
  h.controller.routeKeyEvent(key(4));
  h.frame();
  assert.equal(h.session.selected, 3, 'first right clamps at cell3; opposed left must not win');
  assert.deepEqual(h.session.heat, [0, 0, 0, 0, 0, 0]);
});

test('a clamped direction releases the slot, so a subsequent opposite direction can move', () => {
  const h = fixture();
  h.controller.routeKeyEvent(key(4)); h.frame();
  assert.equal(h.session.selected, 0);
  assert.equal(h.controller._pendingNativeKey, null);
  h.controller.routeKeyEvent(key(6)); h.frame();
  assert.equal(h.session.selected, 1);
});

test('first direction prevents later OK from creating a hold before its scheduled consumption', () => {
  const h = fixture();
  h.controller.routeKeyEvent(key(6));
  h.controller.routeKeyEvent(key(5));
  assert.equal(h.session.holding, null);
  h.frame();
  assert.equal(h.session.selected, 1);
  assert.equal(h.session.holding, null);
  h.controller.routeKeyEvent(key(5));
  assert.deepEqual(h.session.holding, { index: 1, startMs: 55 });
});

test('an unused active phone digit occupies the first slot then is consumed by default KeyProc', () => {
  const h = fixture();
  h.controller.routeKeyEvent(key(0)); h.controller.routeKeyEvent(key(6));
  assert.equal(h.controller._pendingNativeKey.key, '0');
  h.frame();
  assert.equal(h.session.selected, 0);
  assert.equal(h.controller._pendingNativeKey, null);
  h.controller.routeKeyEvent(key(6)); h.frame();
  assert.equal(h.session.selected, 1);
});

test('first OK retains its original callback clock while rejecting a later direction', () => {
  const h = fixture();
  h.controller.routeKeyEvent(key(5));
  h.controller.routeKeyEvent(key(6));
  h.frame();
  assert.equal(h.session.selected, 0);
  assert.deepEqual(h.session.holding, { index: 0, startMs: 0 });
  assert.equal(h.controller._pendingNativeKey.key, '5');
  h.controller.routeKeyUp(key(6));
  assert.equal(h.controller._pendingNativeKey.key, '5');
  assert.deepEqual(h.session.holding, { index: 0, startMs: 0 });
  assert.deepEqual(h.session.decayDelay, [0, 0, 0, 0, 0, 0]);
  h.controller.routeKeyUp(enter);
  assert.equal(h.controller._pendingNativeKey.key, '5');
  assert.deepEqual(h.session.holding, { index: 0, startMs: 0 });
  assert.deepEqual(h.session.decayDelay, [0, 0, 0, 0, 0, 0]);
  h.controller.routeKeyUp(key(5));
  assert.equal(h.controller._pendingNativeKey, null);
  assert.equal(h.session.holding, null);
  assert.equal(h.session.releasedAt[0], h.controller.nowMs);
  assert.equal(h.session.decayDelay[0], 3000);
});

test('heat-earned success clears held OK before the following popup Render', () => {
  const h = fixture();
  for (const index of [0, 1, 2]) {
    h.controller.press(index); h.frame(1500); h.controller.release();
  }
  h.controller.press(5); h.frame(1500);
  assert.equal(h.session.popup, -1, 'success uses the previous painted stage bytes');
  h.frame();
  assert.equal(h.session.popup, 2);
  assert.equal(h.session.holding, null);
  assert.equal(h.controller._pendingNativeKey, null, 'ID1 Process clears _iKeyCode after SetPop(2) at0x53ea4..0x53eb8');
  h.frame();
  assert.equal(h.controller.finished, false, 'held OK must not automatically acknowledge success next Render');
  h.controller.routeKeyEvent(key(5)); h.frame();
  assert.equal(h.controller.finished, true, 'a new post-success OK remains able to acknowledge');
});

for (const popup of [0, 2, 3]) test(`popup${popup} retains ignored direction until a real release`, () => {
  const h = fixture({ popup: true });
  if (popup !== 0) h.session.openPopup(popup); // Explicit synthetic popup fixture.
  h.controller.routeKeyEvent(key(6)); h.frame();
  assert.equal(h.session.popup, popup);
  assert.equal(h.controller._pendingNativeKey.key, '6');
  h.controller.routeKeyEvent(key(5));
  assert.equal(h.controller._pendingNativeKey.key, '6');
  h.controller.routeKeyUp(key(4));
  assert.equal(h.controller._pendingNativeKey.key, '6');
  h.controller.routeKeyUp(key(6));
  assert.equal(h.controller._pendingNativeKey, null);
});

test('the instruction OK still waits for scheduled Render before opening the dryer', () => {
  const h = fixture({ popup: true });
  h.controller.routeKeyEvent(key(5));
  assert.equal(h.session.popup, 0);
  h.frame();
  assert.equal(h.session.popup, -1);
});

test('legacy dryer callers keep their existing immediate direction behavior', () => {
  const h = fixture({ native: false });
  h.controller.routeKeyEvent(key(6)); assert.equal(h.session.selected, 1);
  h.controller.routeKeyEvent(key(4)); assert.equal(h.session.selected, 0);
});

const root = resolve(__TESTS_DIR, '..');
for (const releaseBeforeRender of [true, false]) test(`native intro canvas ${releaseBeforeRender ? 'released tap' : 'held DOWN'} acknowledges at the next Render`, () => {
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const s = mounted.session, ctl = mounted.controller;
    const target = mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 90, clientY: 151,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    const before = s.snapshot(), phase = ctl.nowMs;
    let paints = 0;
    const paint = ctl._paint.bind(ctl);
    ctl._paint = (...args) => { paints++; return paint(...args); };
    pointer('pointerdown');
    assert.equal(s.popup, 0, 'DOWN only reserves the shared native OK key');
    assert.notEqual(ctl._pendingNativeKey, null);
    assert.equal(ctl.nowMs, phase);
    assert.equal(paints, 0, 'the callback must not paint');
    if (releaseBeforeRender) {
      pointer('pointerup');
      // Approved ROP1-B45 (S14-05): KeyReleased 0x53f5c used to drop this tap.
      assert.notEqual(ctl._pendingNativeKey, null, 'unconsumed popup OK survives the UP');
      assert.equal(ctl._pendingNativeKeyReleased, true);
    }
    assert.equal(s.popup, 0);
    assert.equal(paints, 0, 'UP must not paint or acknowledge the popup');
    assert.deepEqual(s.heat, before.heat);
    assert.deepEqual(s.stages, before.stages);
    time += 55; ctl.step();
    assert.equal(s.popup, -1);
    assert.equal(ctl._pendingNativeKey, null);
    if (!releaseBeforeRender) pointer('pointerup');
    time += 55; ctl.step();
    assert.equal(s.popup, -1, 'ACK must not repeat as active input');
    assert.deepEqual(s.heat, before.heat);
    assert.equal(s.holding, null);
    assert.deepEqual(s.releasedAt, [null, null, null, null, null, null]);
    assert.deepEqual(s.decayDelay, [0, 0, 0, 0, 0, 0]);
    assert.equal(s.peekResult(), null);
  } finally { mounted?.destroy(); env.restore(); }
});

test('legacy intro canvas DOWN still acknowledges immediately', () => {
  const env = createMiniExitDom(root);
  let mounted;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: false,
      now: () => 100050, scheduler: { requestFrame: () => 1, cancelFrame() {} } });
    const target = mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 90, clientY: 151,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown');
    assert.equal(mounted.session.popup, -1);
    pointer('pointerup');
    assert.equal(mounted.session.popup, -1);
    assert.equal(mounted.session.holding, null);
  } finally { mounted?.destroy(); env.restore(); }
});

for (const cellButton of [false, true]) test(`actual mounted ${cellButton ? 'cell' : 'canvas'} pointer release does not stamp grace when no cell was held`, async () => {
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const s = mounted.session, ctl = mounted.controller;
    const frame = () => { time += 55; ctl.step(); };
    const dispatchKey = (digit, type) => container.children[0].dispatchEvent({
      type, ...key(digit), bubbles: true, preventDefault() {}, stopPropagation() {} });
    dispatchKey(5, 'keydown'); frame(); dispatchKey(5, 'keyup');
    dispatchKey(6, 'keydown');
    const target = cellButton
      ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
      : mounted.currentCanvas();
    assert.ok(target);
    const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown');
    assert.equal(s.selected, 3);
    assert.equal(s.holding, null);
    frame(); dispatchKey(4, 'keyup'); frame();
    const before = s.snapshot();
    pointer('pointerup');
    assert.equal(s.decayDelay[3], 0);
    assert.equal(s.releasedAt[3], null);
    assert.equal(s.holding, null);
    assert.deepEqual(s.heat, before.heat, 'pointer callback does not service heat');
    assert.deepEqual(s.stages, before.stages, 'pointer callback does not acknowledge another Render');
  } finally { mounted?.destroy(); env.restore(); }
});

test('legacy pointerup after a cancelled hold remains a no-op on both mounted targets', () => {
  for (const cellButton of [false, true]) {
    const env = createMiniExitDom(root);
    let mounted;
    try {
      const container = new env.support.El('div');
      mounted = mountMiniGame(container, { id: 1, nativeDryerInput: false,
        now: () => 100050, scheduler: { requestFrame: () => 1, cancelFrame() {} } });
      mounted.controller.confirm();
      const target = cellButton
        ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
        : mounted.currentCanvas();
      const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
        pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
      pointer('pointerdown'); mounted.controller.cancelPress();
      const before = mounted.session.snapshot();
      pointer('pointerup');
      assert.deepEqual(mounted.session.snapshot(), before);
    } finally { mounted?.destroy(); env.restore(); }
  }
});

for (const [nativeDryerInput, cellButton] of [[true, true], [true, false], [false, true]]) {
  test(`${nativeDryerInput ? 'native' : 'legacy'} ${cellButton ? 'cell' : 'canvas'} pointerup samples the release clock once per admitted event`, () => {
    const env = createMiniExitDom(root);
    let mounted, clock = 100050;
    try {
      const container = new env.support.El('div');
      mounted = mountMiniGame(container, { id: 1, nativeDryerInput,
        now: () => clock++, scheduler: { requestFrame: () => 1, cancelFrame() {} } });
      const ctl = mounted.controller, s = mounted.session;
      ctl.confirm(); clock += 55; ctl.step();
      const target = cellButton
        ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
        : mounted.currentCanvas();
      const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
        pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
      pointer('pointerdown'); ctl.cancelPress();
      assert.equal(s.holding, null);
      const samples = [], release = ctl.release.bind(ctl);
      ctl.release = (...args) => {
        const result = release(...args);
        samples.push({ clock, releasedAt: s.releasedAt[3] });
        return result;
      };
      pointer('pointerup');
      assert.equal(samples.length, nativeDryerInput ? 1 : 0,
        `one bubbling event must not overwrite its first release stamp: ${JSON.stringify(samples)}`);
      if (nativeDryerInput) assert.equal(s.releasedAt[3], samples[0].releasedAt);
    } finally { mounted?.destroy(); env.restore(); }
  });
}

for (const cellButton of [false, true]) test(`native app-hide ${cellButton ? 'cell' : 'canvas'} gesture releases with its pause stamp; the hidden UP is dropped`, () => {
  // v6 pauseGuestForActivity flushes UP(20) per tracked touch before the pause
  // lambda, and drops touch UPs while the pause stands: the release carries
  // the pause stamp (grace on resume), and the later hidden lift delivers
  // nothing - it must not re-stamp.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = cellButton
      ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
      : mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown'); time += 550; ctl.step();
    assert.equal(s.heat[3], 550);
    let releases = 0;
    const release = ctl.release.bind(ctl);
    ctl.release = (...args) => { releases++; return release(...args); };
    ctl.setActive(false, { appNotification: true });
    assert.equal(releases, 1, 'app-hide flushes exactly one pause release');
    const before = s.snapshot(), phase = ctl.nowMs;
    assert.equal(s.releasedAt[3], phase);
    assert.equal(s.decayDelay[3], 3000);
    assert.equal(s.holding, null);
    assert.equal(ctl._pendingNativeKey, null);
    time += 20; pointer('pointerup');
    assert.equal(releases, 1, 'the hidden UP is untracked after the flush and delivers nothing');
    assert.equal(s.releasedAt[3], phase, 'no re-stamp');
    assert.equal(ctl.nowMs, phase, 'UP samples the clock without running Process');
    assert.deepEqual(s.heat, before.heat);
    assert.deepEqual(s.stages, before.stages);
    time += 2915; ctl.setActive(true, { appNotification: true }); time += 55; ctl.step();
    // Approved ROP1-B379 (S18-01): the 2915ms hidden span consumes no grace, so only the 55ms visible span counts.
    assert.equal(s.heat[3], 550); assert.equal(s.decayDelay[3], 3000);
    // 2945ms more of VISIBLE time burns the 3000ms grace (the expiry pass subtracts nothing).
    time += 2945; ctl.step();
    assert.equal(s.heat[3], 550); assert.equal(s.decayDelay[3], 0);
    time += 55; ctl.step();
    assert.equal(s.heat[3], 495);
  } finally { mounted?.destroy(); env.restore(); }
});

for (const cellButton of [false, true]) test(`native ${cellButton ? 'cell' : 'canvas'} cancel releases with grace exactly like a lift`, () => {
  // v6 cancelActiveTouches delivers UP(20) per tracked touch - identical to a
  // finger lift - so a tracked cancel must stamp and cool, never vanish.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = cellButton
      ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
      : mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    const idle = s.snapshot();
    pointer('pointercancel');
    assert.deepEqual(s.snapshot(), idle, 'an untracked cancel delivers nothing');
    pointer('pointerdown'); time += 550; ctl.step();
    assert.equal(s.heat[3], 550);
    pointer('pointercancel');
    assert.equal(s.holding, null);
    assert.equal(s.releasedAt[3], ctl.nowMs);
    assert.equal(s.decayDelay[3], 3000);
    time += 3055; ctl.step(); time += 55; ctl.step();
    assert.equal(s.heat[3], 495, 'grace expires and the cell cools like after a lift');
  } finally { mounted?.destroy(); env.restore(); }
});

for (const cellButton of [false, true]) test(`native ${cellButton ? 'cell' : 'canvas'} bare UP is dropped; a tracked UP stamps once`, () => {
  // v6 consumes untracked UPs without an event: a lift with no tracked finger
  // must not stamp, and a second lift must not re-stamp the first release.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = cellButton
      ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
      : mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    const idle = s.snapshot();
    pointer('pointerup');
    assert.deepEqual(s.snapshot(), idle, 'a bare UP delivers nothing');
    pointer('pointerdown'); time += 550; ctl.step();
    pointer('pointerup');
    const stamp = s.releasedAt[3];
    assert.notEqual(stamp, null, 'the tracked UP stamps');
    time += 500; pointer('pointerup');
    assert.equal(s.releasedAt[3], stamp, 'the second lift is untracked after the first and re-stamps nothing');
  } finally { mounted?.destroy(); env.restore(); }
});

for (const [nativeDryerInput, appNotification] of [[true, false], [false, true]]) {
  for (const cellButton of [false, true]) test(`${nativeDryerInput ? 'native ordinary pause' : 'legacy app Hide'} ${cellButton ? 'cell' : 'canvas'} UP grants no grace`, () => {
    const env = createMiniExitDom(root);
    let mounted, time = 100050;
    try {
      const container = new env.support.El('div');
      mounted = mountMiniGame(container, { id: 1, nativeDryerInput,
        now: () => time, scheduler: { requestFrame: () => 1, cancelFrame() {} } });
      const ctl = mounted.controller, s = mounted.session;
      ctl.confirm(); time += 55; ctl.step();
      const target = cellButton
        ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
        : mounted.currentCanvas();
      const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
        pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
      pointer('pointerdown'); ctl.setActive(false, { appNotification });
      const before = s.snapshot(); time += 3300; pointer('pointerup');
      assert.deepEqual(s.snapshot(), before);
      assert.equal(s.holding, null);
      assert.equal(ctl._pendingNativeKey, null);
    } finally { mounted?.destroy(); env.restore(); }
  });
}

for (const cellButton of [false, true]) test(`native ${cellButton ? 'cell' : 'canvas'} third finger DOWN is dropped; two fingers keep their cells`, () => {
  // v6 onTouchEvent admits DOWN only while fewer than two ids are tracked
  // (mid 197 @0x3c878 pc 0x67-0x71): the third simultaneous DOWN delivers
  // nothing - no press, no selection move, no tracking.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const down = (pointerId, clientX, clientY, isPrimary, cell) => {
      const target = cellButton
        ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[cell]
        : mounted.currentCanvas();
      assert.ok(target);
      target.dispatchEvent({ type: 'pointerdown', clientX, clientY, pointerId,
        isPrimary, bubbles: true, preventDefault() {}, stopPropagation() {} });
    };
    const up = (pointerId, clientX, clientY, isPrimary) => {
      const target = cellButton
        ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
        : mounted.currentCanvas();
      target.dispatchEvent({ type: 'pointerup', clientX, clientY, pointerId,
        isPrimary, bubbles: true, preventDefault() {}, stopPropagation() {} });
    };
    down(7, 90, 175, true, 2);
    assert.equal(s.selected, 2);
    down(8, 150, 175, false, 3);
    assert.equal(s.selected, 3);
    const before = s.snapshot();
    down(9, 90, 223, false, 4);
    assert.equal(s.selected, 3, 'the third DOWN must not move selection');
    assert.deepEqual(s.snapshot(), before, 'the third DOWN delivers nothing at all');
    up(9, 90, 223, false);
    assert.deepEqual(s.snapshot(), before, 'the untracked third UP is dropped');
    up(8, 150, 175, false);
    assert.equal(s.releasedAt[3], null, 'a latched second finger UP does not stamp (owner 7 remains)');
    assert.notEqual(s.holding, null, 'hold continues after second UP');
    up(7, 90, 175, true);
    assert.notEqual(s.releasedAt[3], null, 'the tracked owning UP stamps');
    assert.equal(s.holding, null);
  } finally { mounted?.destroy(); env.restore(); }
});

test('native stale primary DOWN flushes the tracked UP before re-pressing', () => {
  // v6 197@0x26-0x2b: a primary DOWN always flushes the stale gesture
  // first - the lost lift is synthesized (release with grace), then the
  // DOWN delivers a fresh press. DOWN, UP, DOWN - never press, press.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = mounted.currentCanvas();
    const pointer = (type, pointerId, isPrimary) => target.dispatchEvent({ type,
      clientX: 120, clientY: 175, pointerId, isPrimary, bubbles: true,
      preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown', 7, true); time += 550; ctl.step();
    assert.equal(s.holding.index, 3);
    assert.equal(s.heat[3], 550);
    pointer('pointerdown', 7, true);
    assert.notEqual(s.releasedAt[3], null, 'the stale finger is released first');
    assert.equal(s.decayDelay[3], 3000);
    assert.equal(s.holding.index, 3, 'then the DOWN re-presses');
    assert.equal(s.heat[3], 550, 'earned heat survives the flush plus re-press');
  } finally { mounted?.destroy(); env.restore(); }
});

test('native background DOWN occupies a tracking slot; its UP delivers a release', () => {
  // MainFrame_setTouchPointTime 0x4e158..0x4e180 also reserves raw XY:
  // an outside positive-X DOWN blocks even the second admitted finger
  // until MiniGame_Render 0x54d90/0x5503c consumes the point.
  // v6 admission is independent of the guest hit test (197@0x67-0xa4
  // tracks before the guest sees the point): a DOWN that misses every
  // cell still occupies one of the two tracking slots, so a later third
  // DOWN is dropped. Approved ROP1-B42: that UP does not stamp cooldown
  // when no cell was held.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = mounted.currentCanvas();
    const pointer = (type, clientX, clientY, pointerId, isPrimary) => target.dispatchEvent({ type,
      clientX, clientY, pointerId, isPrimary, bubbles: true,
      preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown', 10, 10, 7, true);
    assert.equal(s.holding, null, 'a background DOWN starts no hold');
    assert.equal(s.selected, 0, 'and moves no selection');
    pointer('pointerdown', 90, 175, 8, false);
    assert.equal(s.selected, 0, 'the pending background XY rejects the second DOWN');
    assert.equal(s.holding, null, 'a rejected DOWN cannot start heating');
    pointer('pointerdown', 150, 175, 9, false);
    assert.equal(s.selected, 0, 'the background DOWN occupies a slot: the third DOWN is dropped');
    pointer('pointerup', 10, 10, 7, true);
    assert.equal(s.holding, null, 'the background UP releases the single hold');
    assert.equal(s.releasedAt[0], null, 'no hold existed, so the UP does not stamp cooldown');
    assert.equal(s.decayDelay[0], 0);
    assert.deepEqual(s.heat, [0, 0, 0, 0, 0, 0], 'no frame ran, so no heat accrued');
    // MainFrame_setTouchReleaseTime 0x4e120 consumes the stored point,
    // then 0x4e12c releases OK; it is another touch-consumption boundary.
    assert.equal(ctl._pendingNativeDryerPoint, null, 'delivered UP consumes raw XY');
    time += 55; ctl.step();
    assert.equal(ctl._pendingNativeDryerPoint, null, 'the following Render leaves no pending outside point');
  } finally { mounted?.destroy(); env.restore(); }
});

test('native cancel with two tracked fingers releases each in ascending id order', () => {
  // v6 cancelActiveTouches (mid 181 @0x3cad0 pc 0x0c-0x22) emits UP(20)
  // per tracked id in ascending-id order: two fingers mean two releases,
  // never one collapsed release. (Order itself is pinned by the shared
  // gate unit tests; here the controller must deliver per-id multiplicity.)
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = mounted.currentCanvas();
    const down = (pointerId, clientX, isPrimary) => target.dispatchEvent({ type: 'pointerdown',
      clientX, clientY: 175, pointerId, isPrimary, bubbles: true,
      preventDefault() {}, stopPropagation() {} });
    down(9, 90, true); down(2, 150, false);
    time += 550; ctl.step();
    let releases = 0;
    const release = ctl.release.bind(ctl);
    ctl.release = (...args) => { releases++; return release(...args); };
    target.dispatchEvent({ type: 'pointercancel', clientX: 200, clientY: 200,
      pointerId: 9, bubbles: true, preventDefault() {}, stopPropagation() {} });
    assert.equal(releases, 2, 'one release per tracked finger');
    assert.equal(s.holding, null);
    assert.notEqual(s.releasedAt[3], null);
    assert.equal(s.decayDelay[3], 3000);
  } finally { mounted?.destroy(); env.restore(); }
});

test('native app-hide with two tracked fingers releases each before deactivating', () => {
  // v6 pauseGuestForActivity (mid 198 @0x3d1a4 pc 0x00) runs the same
  // per-id UP flush before queueing the pause: two tracked fingers mean
  // two releases, then the controller goes inactive.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = mounted.currentCanvas();
    const down = (pointerId, clientX, isPrimary) => target.dispatchEvent({ type: 'pointerdown',
      clientX, clientY: 175, pointerId, isPrimary, bubbles: true,
      preventDefault() {}, stopPropagation() {} });
    down(9, 90, true); down(2, 150, false);
    time += 550; ctl.step();
    let releases = 0;
    const release = ctl.release.bind(ctl);
    ctl.release = (...args) => { releases++; return release(...args); };
    ctl.setActive(false, { appNotification: true });
    assert.equal(releases, 2, 'one pause release per tracked finger');
    assert.equal(ctl.active, false);
    assert.equal(s.holding, null);
    assert.notEqual(s.releasedAt[3], null);
  } finally { mounted?.destroy(); env.restore(); }
});

test('native app-hide releases a keyboard hold with its pause stamp; the hidden keyboard UP is dropped (Approved ROP1-B113)', () => {
  // Approved ROP1-B113 (S05-01, round 10): Hide terminates a live ID1 keyboard
  // hold at the hide clock sample before v6 lambda$queueKey (mid 188 @0x3cea8
  // pc 0x00-0x10) drops hidden key DOWN/UP, so a release lost while hidden
  // cannot keep heating after Show.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const frame = () => { time += 55; ctl.step(); };
    const dispatchKey = (digit, type) => container.children[0].dispatchEvent({
      type, ...key(digit), bubbles: true, preventDefault() {}, stopPropagation() {} });
    dispatchKey(5, 'keydown'); frame();
    assert.deepEqual(s.holding, { index: 0, startMs: 55 });
    ctl.setActive(false, { appNotification: true });
    assert.equal(s.holding, null, 'Hide releases the keyboard hold');
    assert.equal(s.releasedAt[0], 110, 'at the hide clock sample');
    assert.deepEqual(s.decayDelay, [3000, 0, 0, 0, 0, 0]);
    assert.equal(ctl.routeKeyEvent(key(6)).handled, false, 'hidden key DOWN is dropped too');
    time += 5000;
    dispatchKey(5, 'keyup');
    assert.equal(s.holding, null);
    assert.equal(s.releasedAt[0], 110, 'dropped hidden UP does not re-stamp');
    ctl.setActive(true, { appNotification: true }); frame();
    assert.equal(s.heat[0], 0, 'hidden span does not heat after Show');
    dispatchKey(5, 'keyup');
    assert.equal(s.holding, null);
    assert.equal(s.releasedAt[0], 110, 'post-show UP with no hold preserves the Hide stamp');
    assert.equal(s.decayDelay[0], 3000);
  } finally { mounted?.destroy(); env.restore(); }
});

test('native view-size change flushes the tracked UP and clears tracking', () => {
  // v6 GameSurface.onSizeChanged (mid 194 @0x3d070) unconditionally runs
  // cancelActiveTouches after the size callback: when the actual host
  // view size changes, every tracked finger is released with grace and
  // the gesture is cleared, so the hold cannot keep heating and a later
  // lift delivers nothing.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown'); time += 550; ctl.step();
    assert.equal(s.heat[3], 550);
    ctl.noteViewSize(240, 400);
    assert.deepEqual(s.holding, { index: 3, startMs: 55 }, 'the first size freezes the buffer without flushing');
    ctl.noteViewSize(320, 533);
    assert.equal(s.holding, null, 'an actual size change releases the hold');
    assert.notEqual(s.releasedAt[3], null);
    assert.equal(s.decayDelay[3], 3000);
    ctl.noteViewSize(320, 533);
    const stamp = s.releasedAt[3];
    time += 550; ctl.step();
    assert.equal(s.heat[3], 550, 'the released cell cannot keep heating');
    pointer('pointerup');
    assert.equal(s.releasedAt[3], stamp, 'the later lift is untracked after the flush');
  } finally { mounted?.destroy(); env.restore(); }
});

test('native visible window blur keeps the hold and stays active', () => {
  // v6 MainActivity.onWindowFocusChanged (mid 244 @0x3dacc pc 0x03)
  // returns on focus loss without any guest event: a blur that leaves
  // the document visible must not synthesize a release or pause.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown'); time += 550; ctl.step();
    assert.deepEqual(s.holding, { index: 3, startMs: 55 });
    env.dom.document.hidden = false;
    env.dom.window.emit('blur', {});
    assert.equal(ctl.active, true, 'a visible blur pauses nothing');
    assert.deepEqual(s.holding, { index: 3, startMs: 55 }, 'and releases nothing');
    assert.equal(s.releasedAt[3], null);
    assert.deepEqual(s.decayDelay, [0, 0, 0, 0, 0, 0]);
  } finally { mounted?.destroy(); env.restore(); }
});

for (const popup of [0, 2, 3]) test(`native popup${popup} hidden pointer UP keeps the unconsumed ACK for the resumed Render`, () => {
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  const exits = [];
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} },
      onExit: result => exits.push(result) });
    const ctl = mounted.controller, s = mounted.session;
    if (popup !== 0) { s.openPopup(popup); ctl.sync(); }
    const target = mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 90, clientY: 151,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown'); ctl.setActive(false, { appNotification: true });
    pointer('pointerup');
    // Approved ROP1-B45 (S14-05): the synthesized hide UP is still a key-up
    // of an unconsumed popup key, so the resumed Render acknowledges it.
    assert.notEqual(ctl._pendingNativeKey, null, 'hidden UP keeps the unconsumed popup ACK');
    assert.equal(ctl._pendingNativeKeyReleased, true);
    assert.equal(s.popup, popup); assert.equal(s.holding, null); assert.equal(exits.length, 0);
    assert.deepEqual(s.decayDelay, [0, 0, 0, 0, 0, 0]);
    time += 3300; ctl.setActive(true, { appNotification: true }); time += 55; ctl.step();
    assert.equal(s.holding, null);
    assert.deepEqual(s.heat, [0, 0, 0, 0, 0, 0]);
    if (popup === 0) {
      assert.equal(s.popup, -1);
      assert.equal(exits.length, 0);
      assert.equal(ctl._pendingNativeKey, null);
      assert.deepEqual(s.releasedAt, [null, null, null, null, null, null]);
      time += 55; ctl.step();
      assert.equal(s.popup, -1);
      assert.equal(s.holding, null);
    } else {
      assert.equal(ctl.finished, true);
      assert.equal(exits.length, 1);
      assert.equal(exits[0].outcome, popup === 2 ? 'success' : 'failure');
      const before = s.snapshot(); pointer('pointerup');
      assert.deepEqual(s.snapshot(), before, 'retired controller rejects late pointer UP');
      assert.equal(exits.length, 1);
    }
  } finally { mounted?.destroy(); env.restore(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini23-zero-slot.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini23-zero-slot", async () => {
/**
 * Literal original ARM histories, 8 captures per game:
 * scratch/rop1-audit-results/mini23-zero-slot-native-26dc1dd-20261003-v1/
 * id2/native.json SHA256 557b61710ab93c61d72141b183af30ee8e344340b919372600ecb9d43dd034ac
 * id3/native.json SHA256 005f21948aff51e751b4210f4f8c43f53dd25be07fc6c08a6ee437b96897ab8f
 * This regression asserts observed logical input/state ordering. The test is
 * not itself an original execution or full-pixel/physical-device proof.
 * V4 APK evidence (v6 host derivation pending W3/W5): GameSurface.onTouchEvent is DEX method 173 (code_off 0x3c4b8);
 * the Math.min(int,int) references for X/Y are at DEX offsets 0x3c576/0x3c5a0,
 * paired with Math.max lower-bound calls to clamp to 0..239/0..399 before
 * NativeBridge.touch. ARM32 MainFrame_setTouchPoint at 0x4df0c only declines an
 * overwrite when the stored X is positive (cmp/bxgt at 0x4df20/0x4df24);
 * MiniGame_checkTouchPoint at 0x53040 later consumes integer points. Thus a
 * negative X cannot reach the native path from Android; browser X=-1 is X=0.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL))));
const INITIAL = [6, 0, 5, 1, 4, 2, 3, 7, 99];
for (const id of [2, 3]) {
  // Approved ROP1-B20 (S06-07): the mounted puzzle/slate queue keeps X>=0
  // (native MainFrame_setTouchPoint 0x4df0c..0x4df28 only kept X>0), so the
  // later piece tap does not replace the stored zero point in the same frame.
  // Approved ROP1-B44 (S14-02): ID3 slate bounds subtract piece heights
  // (Gbm_getHeight 0x3f168: 24, 49, 94) instead of piece widths (Gbm_getWidth
  // 0x3f178: 43, 51, 97 in MiniGame_Initialize 0x55f80..0x56018), yielding
  // initial positions [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }].
  it(`Approved ROP1-B20 (S06-07): ID${id} consumes X=0 and does not apply a later point`, async () => {
    const env = createRasterMiniEnvironment(ROOT), session = new MiniGameSession({ id });
    let now = 100050, next = 0;
    const pending = new Map(), scheduler = {
      requestFrame(fn) { pending.set(++next, fn); return next; },
      cancelFrame(key) { pending.delete(key); },
    };
    const frame = (ms = 55) => {
      now += ms; const due = [...pending.values()]; pending.clear(); for (const fn of due) fn(now);
    };
    const parent = env.dom.document.createElement('div');
    const handle = mountMiniGame(parent, { session, nativeKeyRender: true, now: () => now, scheduler,
      assets: { groupChildren(name) { return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format })); } },
    });
    try {
      const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS')[0];
      assert.ok(canvas); await env.raster.settle(); frame(0);
      const tap = (x, y) => {
        for (const type of ['pointerdown', 'pointerup']) canvas.dispatchEvent({ type, pointerId: 7, bubbles: true,
          clientX: x, clientY: y, preventDefault() {}, stopPropagation() {} });
      };
      const intro = canvas.toBuffer('image/png');
      tap(-1, 200); assert.equal(session.snapshot().popup, 0); frame();
      assert.equal(session.snapshot().popup, -1); assert.deepEqual(canvas.toBuffer('image/png'), intro);
      tap(0, 200); assert.equal(session.snapshot().popup, -1); frame();
      assert.equal(session.snapshot().popup, -1);
      const before = session.snapshot();
      tap(0, 200); tap(...(id === 2 ? [147, 187] : [120, 200]));
      assert.deepEqual(session.snapshot(), before); frame();
      if (id === 2) {
        assert.deepEqual(before.board, INITIAL);
        assert.deepEqual(session.snapshot().board, INITIAL, 'the later piece tap does not replace X=0');
      } else {
        assert.deepEqual(before.positions, [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }]);
        assert.deepEqual(session.snapshot().positions, before.positions, 'the later slate tap does not replace X=0');
      }
      const settled = session.snapshot(); frame(); assert.deepEqual(session.snapshot(), settled);
      tap(...(id === 2 ? [147, 187] : [120, 200])); frame();
      if (id === 2) {
        assert.deepEqual(session.snapshot().board, [6, 0, 5, 1, 4, 99, 3, 7, 2], 'once Render clears X=0, the next frame accepts a piece tap');
      } else {
        assert.deepEqual(session.snapshot().positions, [{ x: 39, y: 61 }, { x: 69, y: 97 }, { x: 23, y: 52 }], 'once Render clears X=0, the next frame centers layer 0 using ROP1-B44 height 24');
      }
    } finally { handle.destroy(); env.restore(); }
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini3-native-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini3-native-render", async () => {
      const createMiniGameController = __imp_0_createMiniGameController;
/**
 * ID3 callback/Render boundaries independently observed in original ARM:
 * scratch/rop1-audit-results/id3-560c231-20261003-v1/*-native.json
 * travel SHA594ba636314797c1c505f119cf73477579d57afbb74b3fcc1622f7bc410186f1;
 * CLR SHA47122a37367b672b4eedcfab026d292ce5140484d8c2c64285e461dd79aaef21.
 * Additional original holds in scratch/id3-held-speed-20261003-v1 show
 * x68 at495ms, x65 at550ms and x53 at770ms, then stop on any mapped keyup.
 * Literal state oracles below include that speed rule's strict boundary.
 * These DOM/controller regressions do not claim physical/browser pixels,
 * pointer equivalence or fresh-story reachability. Duplicate-key timestamp
 * admission below is the existing adapter contract, not a new native trace.
 */

const LIMITS = [{ x: 77, y: 103 }, { x: 69, y: 95 }, { x: 23, y: 49 }];
const key = (value, extra = {}) => ({ key: value,
  code: /^\d$/.test(value) ? `Digit${value}` : value, ...extra });
function clock() {
  let time = 100050, next = 0;
  const pending = new Map();
  return { now: () => time,
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; },
      cancelFrame(id) { pending.delete(id); } },
    pending: () => pending.size,
    advance(dt) { time += dt; },
    frame(dt = 55) { time += dt; const due = [...pending.values()]; pending.clear();
      for (const fn of due) fn(time); },
  };
}
function harness(nativeKeyRender = true) {
  const time = clock(), session = new MiniGameSession({ id: 3, slateLimits: LIMITS });
  const paints = [], exits = [], order = [];
  for (const method of ['dispatch', 'tick', 'didRender']) {
    const original = session[method].bind(session);
    session[method] = (...args) => { order.push(method); return original(...args); };
  }
  const controller = createMiniGameController(session, { nativeKeyRender,
    now: time.now, scheduler: time.scheduler,
    onFrame() { order.push('frame'); },
    onPaint(snapshot, context) { order.push('paint'); paints.push({ snapshot, context }); },
    onExit(result, receipt) { order.push('exit'); exits.push({ result, receipt }); },
  });
  time.frame(0); // A real initial scheduled paint, not an input dispatch.
  return { time, session, controller, paints, exits, order };
}
function ack(h) {
  h.controller.routeKeyEvent(key('5')); h.time.frame(); h.controller.routeKeyUp(key('5'));
  assert.equal(h.session.snapshot().popup, -1);
}

describe('Pack1 ID3 native scheduled key/return contract', () => {
  it('intro ACK changes neither state nor paints until Render; no fake verdict follows OK', () => {
    const h = harness();
    try {
      const before = h.session.snapshot(), paints = h.paints.length; h.order.length = 0;
      assert.deepEqual(h.controller.routeKeyEvent(key('5')), { handled: true, action: null, pending: true });
      assert.deepEqual(h.session.snapshot(), before); assert.equal(h.paints.length, paints);
      assert.deepEqual(h.order, []); h.time.frame();
      assert.equal(h.session.snapshot().popup, -1); assert.equal(h.paints.length, paints + 1);
      assert.equal(h.controller._pendingNativeKey, null);
      assert.ok(h.order.indexOf('dispatch') < h.order.indexOf('tick'));
      assert.ok(h.order.indexOf('tick') < h.order.indexOf('paint'));
      h.controller.routeKeyUp(key('5'));
      for (const value of ['Enter', '5']) {
        const state = h.session.snapshot(); h.controller.routeKeyEvent(key(value));
        assert.deepEqual(h.session.snapshot(), state); h.time.frame();
        assert.deepEqual(h.session.snapshot(), state);
        assert.equal(h.session.peekResult(), null); assert.equal(h.exits.length, 0);
        assert.equal(h.controller._pendingNativeKey, null); h.controller.routeKeyUp(key(value));
      }
    } finally { h.controller.destroy(); }
  });

  it('0/#/* and their keypad aliases select exactly once at Render, not callback', () => {
    const h = harness();
    try {
      ack(h);
      for (const [event, layer] of [[key('0'), 1], [key('#'), 2], [key('*'), 0],
        [key('', { code: 'NumpadSubtract' }), 2], [key('', { code: 'NumpadMultiply' }), 0]]) {
        const before = h.session.snapshot(), paints = h.paints.length;
        h.controller.routeKeyEvent(event);
        assert.deepEqual(h.session.snapshot(), before); assert.equal(h.paints.length, paints);
        h.time.frame(); assert.equal(h.session.snapshot().selectedLayer, layer);
        assert.deepEqual(h.session.snapshot().positions, LIMITS);
        assert.equal(h.controller._pendingNativeKey, null);
        const dispatches = h.order.filter(v => v === 'dispatch').length;
        h.time.frame(); assert.equal(h.order.filter(v => v === 'dispatch').length, dispatches);
        h.controller.routeKeyUp(event);
      }
    } finally { h.controller.destroy(); }
  });

  // S14-08: MainActivity.dispatchKeyEvent (DEX 0x3d574 pc0x15..0x19)
  // drops keys mapped to0 by toWipiKey (0x3d634 pc0x0a). Delivered UPs
  // clear key/time in MiniGame_KeyReleased 0x53f5c..0x53f60; otherwise
  // MiniGame_KeyProc 0x54c7c..0x54c9c retains the held direction.
  it('one held left event moves across eight Renders and an unmapped UP; a mapped UP stops it', () => {
    const h = harness();
    try {
      ack(h); h.controller.routeKeyEvent(key('0')); h.time.frame(); h.controller.routeKeyUp(key('0'));
      const event = key('ArrowLeft'), before = h.session.snapshot(), paints = h.paints.length;
      h.controller.routeKeyEvent(event); event.key = event.code = 'ArrowRight';
      assert.deepEqual(h.session.snapshot(), before); assert.equal(h.paints.length, paints);
      const pending = h.controller._pendingNativeKey, pressedAt = h.controller._nativeSlatePressedAt;
      assert.equal(h.controller.routeKeyUp(key('a')), false);
      assert.equal(h.controller._pendingNativeKey, pending);
      assert.equal(h.controller._nativeSlatePressedAt, pressedAt);
      for (const x of [68, 67, 66, 65, 64, 63, 62, 61]) {
        h.time.frame(); assert.deepEqual(h.session.snapshot().positions,
          [{ x: 77, y: 103 }, { x, y: 95 }, { x: 23, y: 49 }]);
        assert.equal(h.controller._pendingNativeKey.key, 'ArrowLeft');
      }
      assert.equal(h.paints.length, paints + 8);
      const released = h.session.snapshot();
      // Approved ROP1-B130 (S14-01): MiniGame_KeyReleased 0x53f54..0x53f60 clears every key; ArrowRight does not stop a held ArrowLeft. Release ArrowLeft before the stop check.
      assert.equal(h.controller.routeKeyUp(key('ArrowRight')), true);
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
      assert.notEqual(h.controller._nativeSlatePressedAt, null);
      assert.deepEqual(h.session.snapshot(), released); assert.equal(h.paints.length, paints + 8);
      assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
      assert.equal(h.controller._pendingNativeKey, null);
      assert.equal(h.controller._nativeSlatePressedAt, null);
      h.time.frame(); h.time.frame(); assert.deepEqual(h.session.snapshot(), released);
    } finally { h.controller.destroy(); }
  });

  it('active CLR returns at scheduled Render without Process, repaint, or fictitious result popup', () => {
    const h = harness();
    try {
      ack(h); const before = h.session.snapshot(), paints = h.paints.length;
      h.order.length = 0; h.controller.routeKeyEvent(key('Escape'));
      assert.deepEqual(h.session.snapshot(), before); assert.equal(h.exits.length, 0);
      assert.equal(h.paints.length, paints); assert.deepEqual(h.order, []);
      h.time.frame(); assert.equal(h.exits.length, 1);
      assert.equal(h.exits[0].result.outcome, 'return');
      assert.equal(h.exits[0].result.successFlag, null); assert.equal(h.session.snapshot().popup, -1);
      assert.equal(h.exits[0].receipt.kind, 'native-key-render-exit');
      assert.equal(h.exits[0].receipt.boundary, 'scheduled-render');
      assert.equal(h.exits[0].receipt.session, h.session);
      assert.equal(h.exits[0].receipt.controller, h.controller);
      assert.equal(h.controller._nativeSlatePressedAt, null);
      assert.equal(h.paints.length, paints); assert.equal(h.time.pending(), 0);
      assert.ok(!h.order.includes('tick') && !h.order.includes('paint') && !h.order.includes('didRender'));
      h.controller.sync(); h.time.frame(); assert.equal(h.paints.length, paints);
      assert.equal(h.exits.length, 1);
    } finally { h.controller.destroy(); }
  });

  // MiniGame_HideNotify 0x53b50..0x53b8c stops sound and writes only the
  // ID4..6 lock direction; MainFrame_HideNotify 0x4e294..0x4e2dc and
  // ShowNotify 0x4e234..0x4e280 stop/restart the timer and sound. None of
  // them clears the ID3 key latch written by MiniGame_KeyPressed
  // 0x53ff0..0x5403c. MiniGame_Render 0x54dbc runs MiniGame_KeyProc
  // 0x542ac before Process, and its ID3 table (0x54464..0x54594) maps
  // 48 -> layer1 (0x54bc0), 35 -> layer2 (0x54c38), 42 -> layer0
  // (0x54b88) and CLR -16 -> exit (0x54c20). Only a delivered key-up
  // clears it (MiniGame_KeyReleased 0x53f20..0x53f60).
  it('app Hide keeps a latched layer selector; KeyProc applies it at the first resumed Render', () => {
    const h = harness();
    try {
      ack(h);
      for (const [event, layer] of [[key('0'), 1], [key('#'), 2], [key('*'), 0]]) {
        const before = h.session.snapshot().selectedLayer;
        h.controller.routeKeyEvent(event);
        const held = h.controller._pendingNativeKey, pressedAt = h.controller._nativeSlatePressedAt;
        h.controller.setActive(false, { appNotification: true });
        h.time.advance(3300);
        assert.equal(h.controller._pendingNativeKey, held, `${event.key} latch survives Hide`);
        assert.equal(h.controller._nativeSlatePressedAt, pressedAt);
        assert.equal(h.session.snapshot().selectedLayer, before, 'Hide itself applies nothing');
        h.controller.setActive(true, { appNotification: true });
        assert.equal(h.session.snapshot().selectedLayer, before, 'Show alone applies nothing');
        h.time.frame();
        assert.equal(h.session.snapshot().selectedLayer, layer,
          `${event.key} applies on the first resumed Render`);
        assert.equal(h.controller._pendingNativeKey, null);
        assert.equal(h.controller._nativeSlatePressedAt, null);
        assert.equal(h.exits.length, 0);
      }
    } finally { h.controller.destroy(); }
  });

  it('app Hide keeps a latched CLR; the first resumed Render returns without a fresh press', () => {
    const h = harness();
    try {
      ack(h);
      h.controller.routeKeyEvent(key('Escape'));
      assert.equal(h.exits.length, 0);
      h.controller.setActive(false, { appNotification: true });
      h.time.advance(3300);
      assert.equal(h.controller._pendingNativeKey?.key, 'Escape');
      h.controller.setActive(true, { appNotification: true });
      h.time.frame();
      assert.equal(h.exits.length, 1);
      assert.equal(h.exits[0].result.outcome, 'return');
      assert.equal(h.controller._pendingNativeKey, null);
    } finally { h.controller.destroy(); }
  });

  it('a delivered UP clears the app-retained selector before the first resumed Render', () => {
    const h = harness();
    try {
      ack(h); h.controller.routeKeyEvent(key('0')); h.time.frame(); h.controller.routeKeyUp(key('0'));
      h.controller.routeKeyEvent(key('*'));
      h.controller.setActive(false, { appNotification: true });
      h.time.advance(3300);
      h.controller.setActive(true, { appNotification: true });
      assert.equal(h.controller.routeKeyUp(key('*')), true,
        'a mapped key-up reports the latch without clearing an unconsumed key');
      assert.equal(h.controller._pendingNativeKey?.key, '*');
      h.time.frame();
      assert.equal(h.session.snapshot().selectedLayer, 0, 'the unconsumed selector reaches KeyProc once');
      assert.equal(h.controller._pendingNativeKey, null);
    } finally { h.controller.destroy(); }
  });

  it('an unused phone key keeps the ID3 latch and its slot across app Hide', () => {
    const h = harness();
    try {
      ack(h);
      h.controller.routeKeyEvent(key('1'));
      const unused = h.controller._pendingNativeKey, pressedAt = h.controller._nativeSlatePressedAt;
      h.controller.setActive(false, { appNotification: true });
      h.time.advance(3300);
      assert.equal(h.controller._pendingNativeKey, unused, 'the default KeyProc entry still owns the slot');
      assert.equal(h.controller._nativeSlatePressedAt, pressedAt);
      h.controller.setActive(true, { appNotification: true });
      h.time.frame();
      assert.equal(h.controller._pendingNativeKey, null, 'the first resumed Render consumes it once');
      assert.equal(h.session.snapshot().selectedLayer, 0);
      h.controller.routeKeyEvent(key('0')); h.time.frame();
      assert.equal(h.session.snapshot().selectedLayer, 1);
    } finally { h.controller.destroy(); }
  });

  it('an unconsumed instruction OK survives a mapped keyup; pause cancels a held direction', () => {
    const h = harness();
    try {
      h.controller.routeKeyEvent(key('5')); const pending = h.controller._pendingNativeKey;
      assert.equal(pending.key, '5');
      assert.equal(h.controller.routeKeyUp(key('a')), false);
      assert.equal(h.controller._pendingNativeKey, pending);
      assert.equal(h.session.snapshot().popup, 0);
      assert.equal(h.controller.routeKeyUp(key('ArrowRight')), true);
      assert.equal(h.controller._pendingNativeKey, pending);
      h.time.frame();
      assert.equal(h.controller._pendingNativeKey, null);
      assert.equal(h.controller._nativeSlatePressedAt, null);
      assert.equal(h.session.snapshot().popup, -1);
      h.controller.routeKeyUp(key('5'));
      h.controller.routeKeyEvent(key('ArrowLeft')); h.controller.pause();
      assert.equal(h.controller._pendingNativeKey, null); h.controller.resume(); h.time.frame();
      assert.equal(h.controller._nativeSlatePressedAt, null);
      assert.deepEqual(h.session.snapshot().positions, LIMITS);
      for (const event of [key('z'), key('5', { ctrlKey: true }), key('5', { isComposing: true }),
        key('5', { target: { tagName: 'INPUT' } })]) {
        assert.equal(h.controller.routeKeyEvent(event).handled, false);
        assert.equal(h.controller._pendingNativeKey, null);
      }
    } finally { h.controller.destroy(); }
  });

  it('between-frame input uses its callback clock: held499/500 move1, held501 moves3', () => {
    const h = harness();
    try {
      ack(h); h.time.advance(25); const pressedAt = h.time.now();
      h.controller.routeKeyEvent(key('ArrowLeft'));
      assert.equal(h.controller._nativeSlatePressedAt, pressedAt);
      h.time.frame(499); assert.equal(h.session.snapshot().positions[0].x, 76);
      h.time.frame(1); assert.equal(h.session.snapshot().positions[0].x, 75);
      h.time.frame(1); assert.equal(h.session.snapshot().positions[0].x, 72);
      assert.equal(h.controller._nativeSlatePressedAt, pressedAt);
      // Approved ROP1-B130 (S14-01): an unrelated release keeps the >500ms stamp. Release ArrowLeft before movement must stop.
      h.controller.routeKeyUp(key('ArrowRight'));
      assert.equal(h.controller._nativeSlatePressedAt, pressedAt);
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
      h.controller.routeKeyUp(key('ArrowLeft'));
      assert.equal(h.controller._nativeSlatePressedAt, null);
      h.time.frame(55); assert.equal(h.session.snapshot().positions[0].x, 72);
    } finally { h.controller.destroy(); }
  });

  it('duplicate/repeat keydown cannot replace the admitted direction or reset its clock', () => {
    const h = harness();
    try {
      ack(h); h.controller.routeKeyEvent(key('ArrowLeft')); const admitted = h.time.now();
      h.time.advance(499);
      h.controller.routeKeyEvent(key('ArrowRight'));
      h.controller.routeKeyEvent(key('ArrowLeft', { repeat: true }));
      assert.equal(h.controller._nativeSlatePressedAt, admitted);
      assert.equal(h.controller._pendingNativeKey.key, 'ArrowLeft');
      h.time.frame(2); assert.equal(h.session.snapshot().positions[0].x, 74);
      // MiniGame_KeyPressed 0x54010..0x5403c admits/stamps only an idle slot.
      assert.equal(h.controller.routeKeyUp(key('a')), false);
      assert.equal(h.controller._nativeSlatePressedAt, admitted);
      assert.equal(h.controller._pendingNativeKey.key, 'ArrowLeft'); h.time.advance(1000);
      h.controller.routeKeyEvent(key('ArrowRight'));
      assert.equal(h.controller._nativeSlatePressedAt, admitted);
      assert.equal(h.controller._pendingNativeKey.key, 'ArrowLeft');
      // Approved ROP1-B130 (S14-01): ArrowRight's release does not clear the admitted ArrowLeft or its stamp. Release ArrowLeft before a new direction can take the slot.
      assert.equal(h.controller.routeKeyUp(key('ArrowRight')), true);
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
      assert.equal(h.controller._nativeSlatePressedAt, admitted);
      assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
      assert.equal(h.controller._pendingNativeKey, null);
      assert.equal(h.controller._nativeSlatePressedAt, null);
      h.controller.routeKeyEvent(key('ArrowRight'));
      assert.equal(h.controller._nativeSlatePressedAt, h.time.now());
      h.time.frame(55); assert.equal(h.session.snapshot().positions[0].x, 75);
    } finally { h.controller.destroy(); }
  });

  it('pause discards the direction and its timestamp; resumed input excludes inactive time', () => {
    const h = harness();
    try {
      ack(h); h.controller.routeKeyEvent(key('ArrowLeft')); h.time.frame(495);
      assert.equal(h.session.snapshot().positions[0].x, 76);
      h.controller.pause(); assert.equal(h.controller._nativeSlatePressedAt, null);
      h.time.advance(10000); h.controller.resume();
      h.controller.routeKeyEvent(key('ArrowLeft')); h.time.frame(55);
      assert.equal(h.session.snapshot().positions[0].x, 75);
      h.controller.destroy(); assert.equal(h.controller._nativeSlatePressedAt, null);
    } finally { h.controller.destroy(); }
  });

  it('key admission before the first RAF records actual time independently of nowMs/_lastT', () => {
    const time = clock(), session = new MiniGameSession({ id: 3, slateLimits: LIMITS });
    session.dispatch({ type: 'confirm' });
    const controller = createMiniGameController(session, { nativeKeyRender: true,
      now: time.now, scheduler: time.scheduler });
    try {
      time.advance(25); controller.routeKeyEvent(key('ArrowLeft'));
      assert.equal(controller.nowMs, 0); assert.equal(controller._lastT, null);
      assert.equal(controller._nativeSlatePressedAt, 100075);
      time.frame(501); assert.equal(session.snapshot().positions[0].x, 74);
      assert.equal(controller.nowMs, 0, 'initial RAF clock anchor is not the key hold origin');
    } finally { controller.destroy(); }
  });

  it('opt-out ID3 and semantic pointer adapters retain their established immediate behavior', () => {
    const legacy = harness(false), native = harness();
    try {
      legacy.controller.routeKeyEvent(key('5')); assert.equal(legacy.session.popup, -1);
      const paints = legacy.paints.length; legacy.controller.routeKeyEvent(key('ArrowLeft'));
      assert.equal(legacy.session.snapshot().positions[0].x, 76);
      assert.equal(legacy.paints.length, paints + 1);
      ack(native); native.controller.exit();
      assert.equal(native.exits[0].result.outcome, 'return');
      assert.equal(native.exits[0].receipt, undefined, 'no keyboard receipt is invented for the semantic adapter');
    } finally { legacy.controller.destroy(); native.controller.destroy(); }
  });
});

class Element {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.nodeType = 1; this.children = [];
    this.style = {}; this.listeners = []; this.attrs = new Map(); this.className = ''; this.textContent = ''; }
  append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
  set innerHTML(value) { this.children = []; this.html = value; }
  get innerHTML() { return this.html ?? ''; }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.get(name) ?? null; }
  addEventListener(type, callback, opts = {}) { this.listeners.push({ type, callback, opts }); }
  emit(type, event = {}) { event.type = type; event.target ??= this;
    event.preventDefault ??= () => { event.prevented = true; };
    event.stopPropagation ??= () => { event.stopped = true; };
    for (const listener of [...this.listeners]) if (listener.type === type && !listener.opts.signal?.aborted) listener.callback(event);
    if (!event.stopped && this.parentNode) this.parentNode.emit(type, event); return event; }
  click() { if (!this.disabled) this.emit('click'); }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.width ?? 240, height: this.height ?? 400 }; }
}
function dom(t) {
  const old = { document: globalThis.document, window: globalThis.window };
  const document = new Element('document'); document.createElement = tag => {
    const e = new Element(tag); if (tag !== 'canvas') return e;
    e.width = e.height = e.writes = 0;
    const c = { canvas: e, fillRect() { e.writes++; }, clearRect() { e.writes++; }, drawImage() { e.writes++; },
      putImageData() { e.writes++; }, fillText() { e.writes++; }, strokeRect() { e.writes++; },
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      getImageData(x, y, w, h) { return this.createImageData(w, h); },
      measureText(text) { return { width: text.length * 8 }; }, save() {}, restore() {} };
    e.getContext = kind => kind === '2d' ? c : null; return e;
  };
  globalThis.document = document; globalThis.window = new Element('window');
  t.after(() => { globalThis.document = old.document; globalThis.window = old.window; }); return document;
}
const walk = (root, match) => [root, ...root.children.flatMap(child => walk(child, match))].filter(match);

it('mounted ID3 focused OK suppresses default activation; CLR receipt retains the actual untouched slate canvas', t => {
  const document = dom(t), time = clock(), session = new MiniGameSession({ id: 3, slateLimits: LIMITS });
  let exit;
  const parent = document.createElement('div'), handle = mountMiniGame(parent, { session,
    nativeKeyRender: true, now: time.now, scheduler: time.scheduler,
    onExit(result, receipt) { exit = { result, receipt }; } });
  try {
    const panel = walk(parent, e => e.className.split(' ').includes('mg-root'))[0];
    const canvas = walk(parent, e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400)[0];
    assert.ok(panel && canvas); time.frame(0); const writes = canvas.writes;
    const event = panel.emit('keydown', key('Enter', { target: document.createElement('button') }));
    assert.equal(event.prevented, true); assert.equal(event.stopped, true);
    assert.equal(session.popup, 0); assert.equal(canvas.writes, writes); assert.equal(exit, undefined);
    time.frame(); assert.equal(session.popup, -1); panel.emit('keyup', key('Enter'));
    const rendered = canvas.writes, before = session.snapshot();
    panel.emit('keydown', key('Escape')); assert.deepEqual(session.snapshot(), before);
    assert.equal(canvas.writes, rendered); assert.equal(exit, undefined);
    time.frame(); assert.equal(exit.result.outcome, 'return');
    assert.equal(exit.receipt.canvas, canvas); assert.equal(exit.receipt.controller, handle.controller);
    assert.equal(exit.receipt.session, session); assert.equal(exit.receipt.boundary, 'scheduled-render');
    assert.equal(canvas.writes, rendered); assert.equal(time.pending(), 0);
  } finally { handle.destroy(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini6-render-key-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini6-render-key-latch", async () => {
      const createMiniGameController = __imp_1_createMiniGameController;
/** Original ID6 KeyPressed -> KeyProc inside Render, including ACK's no-paint tail. */

function schedulerClock() {
  let time = 0, id = 0;
  const jobs = new Map();
  return {
    now: () => time,
    scheduler: {
      requestFrame(fn) { jobs.set(++id, fn); return id; },
      cancelFrame(key) { jobs.delete(key); },
    },
    pending: () => jobs.size,
    frame(dt = 55) {
      time += dt;
      const due = [...jobs.values()];
      jobs.clear();
      for (const fn of due) fn(time);
    },
  };
}

function harness({ id = 6, nativeKeyRender = true, session = createMiniGame(id) } = {}) {
  const clock = schedulerClock(), paints = [], pauses = [], effects = [], exits = [], order = [];
  const tick = session.tick.bind(session), didRender = session.didRender.bind(session), dispatch = session.dispatch.bind(session);
  session.tick = (...args) => { order.push('tick'); return tick(...args); };
  session.didRender = (...args) => { order.push('didRender'); return didRender(...args); };
  session.dispatch = (...args) => { order.push('dispatch'); return dispatch(...args); };
  const ctl = createMiniGameController(session, {
    now: clock.now, scheduler: clock.scheduler, nativeKeyRender,
    onFrame() { order.push('frame'); },
    onPaint(snap, context) { order.push('paint'); paints.push({ snap, context }); },
    onTimerPause(value) { order.push('timer'); pauses.push(value); },
    onEffects(values) { order.push('effects'); effects.push(...values); },
    onExit(result, receipt) { order.push('exit'); exits.push({ result, receipt }); },
  });
  return { clock, session, ctl, paints, pauses, effects, exits, order };
}

const key = (value, extra = {}) => ({ key: value, code: /^\d$/.test(value) ? `Digit${value}` : value, ...extra });
// The stored native trace uses phone '2'=up. Its browser adapter is ArrowUp;
// browser digit2 retains the explicitly configured PC keypad/down convention.
const nativeKey = (code) => key(code === 50 ? 'ArrowUp' : code === 54 ? 'ArrowRight' : '5');
const projection = (session) => {
  const snap = session.snapshot();
  return { popup: snap.popup, digits: snap.digits, selectedDigit: snap.selectedDigit,
    outcome: snap.result?.outcome ?? null, resultTaken: snap.resultTaken };
};

describe('Pack1 ID6 native render key latch', () => {
  const attempts = [
    { name: 'wrong', inputs: [53, 53, 53], expected: [
      [-1, [0, 0, 0], 0, null], [3, [0, 0, 0], 0, null], [3, [0, 0, 0], 0, 'failure'],
    ] },
    { name: 'success', inputs: [53, 50, 50, 50, 50, 54, 50, 54, 50, 50, 50, 50, 50, 53, 53], expected: [
      [-1, [0, 0, 0], 0, null], [-1, [1, 0, 0], 0, null], [-1, [2, 0, 0], 0, null],
      [-1, [3, 0, 0], 0, null], [-1, [4, 0, 0], 0, null], [-1, [4, 0, 0], 1, null],
      [-1, [4, 1, 0], 1, null], [-1, [4, 1, 0], 2, null], [-1, [4, 1, 1], 2, null],
      [-1, [4, 1, 2], 2, null], [-1, [4, 1, 3], 2, null], [-1, [4, 1, 4], 2, null],
      [-1, [4, 1, 5], 2, null], [2, [4, 1, 5], 2, null], [2, [4, 1, 5], 2, 'success'],
    ] },
  ];
  for (const attempt of attempts) {
    for (let target = 0; target < attempt.inputs.length; target += 1) {
      it(`${attempt.name} literal input${target}: before/pressed/held-render/released`, () => {
        const h = harness();
        try {
          h.clock.frame(0);
          for (let prior = 0; prior < target; prior += 1) {
            h.ctl.routeKeyEvent(nativeKey(attempt.inputs[prior]));
            h.clock.frame();
            h.ctl.routeKeyUp(nativeKey(attempt.inputs[prior]));
          }
          const before = h.session.snapshot(), paintCount = h.paints.length,
            effectsCount = h.effects.length, pausesCount = h.pauses.length, clockBefore = h.ctl.now();
          h.order.length = 0;
          const event = nativeKey(attempt.inputs[target]);
          assert.equal(h.ctl.routeKeyEvent(event).handled, true);
          assert.deepEqual(h.session.snapshot(), before, 'KeyPressed stores only a key');
          assert.equal(h.paints.length, paintCount);
          assert.equal(h.effects.length, effectsCount);
          assert.equal(h.pauses.length, pausesCount);
          assert.equal(h.ctl.now(), clockBefore);
          assert.deepEqual(h.order, [], 'no mini Process or render at pressed/held outer Process');
          h.clock.frame();
          const [popup, digits, selectedDigit, outcome] = attempt.expected[target];
          assert.deepEqual(projection(h.session), { popup, digits, selectedDigit, outcome, resultTaken: outcome !== null });
          if (outcome === null) {
            assert.equal(h.paints.length, paintCount + 1);
            assert.ok(h.order.indexOf('dispatch') < h.order.indexOf('tick'));
            assert.ok(h.order.indexOf('tick') < h.order.indexOf('paint'));
            assert.ok(h.order.indexOf('paint') < h.order.indexOf('didRender'));
            assert.equal(h.paints.at(-1).context.advance, true);
            assert.equal(h.clock.pending(), 1, 'same render owner schedules the next frame');
          } else {
            assert.equal(h.paints.length, paintCount, 'ACK retains the completed result popup surface');
            assert.ok(!h.order.includes('tick') && !h.order.includes('paint') && !h.order.includes('didRender'));
            assert.equal(h.exits.length, 1);
            assert.equal(h.exits[0].receipt.kind, 'native-key-render-exit');
            assert.equal(h.exits[0].receipt.boundary, 'scheduled-render');
            assert.equal(h.exits[0].receipt.session, h.session);
            assert.equal(h.exits[0].receipt.controller, h.ctl);
            assert.equal(h.clock.pending(), 0);
          }
          const rendered = h.session.snapshot(), renderCount = h.paints.length;
          h.ctl.routeKeyUp(event);
          assert.deepEqual(h.session.snapshot(), rendered, 'KeyReleased changes only the latch');
          assert.equal(h.paints.length, renderCount);
        } finally { h.ctl.destroy(); }
      });
    }
  }

  it('first key wins, ignores repeats, and an ignored popup key persists until the latched key is released', () => {
    const h = harness();
    try {
      h.ctl.routeKeyEvent(key('ArrowUp'));
      h.ctl.routeKeyEvent(key('5'));
      h.clock.frame();
      assert.equal(h.session.snapshot().popup, 0);
      h.ctl.routeKeyEvent(key('Enter', { repeat: true }));
      h.clock.frame();
      assert.equal(h.session.snapshot().popup, 0);
      assert.equal(h.ctl.routeKeyUp(key('z')), false);
      assert.notEqual(h.ctl._pendingNativeKey, null);
      // Approved ROP1-B130 (S14-01): MiniGame_KeyReleased 0x53f54..0x53f60 clears every key; ArrowRight keeps ArrowUp. Release ArrowUp before Enter.
      assert.equal(h.ctl.routeKeyUp(key('ArrowRight')), true);
      assert.equal(h.ctl._pendingNativeKey?.key, 'ArrowUp');
      assert.equal(h.ctl.routeKeyUp(key('ArrowUp')), true);
      assert.equal(h.ctl._pendingNativeKey, null);
      h.ctl.routeKeyEvent(key('Enter'));
      h.clock.frame();
      assert.equal(h.session.snapshot().popup, -1);
      h.ctl.routeKeyEvent(key('ArrowUp'));
      h.ctl.routeKeyEvent(key('ArrowUp', { repeat: true }));
      h.ctl.routeKeyEvent(key('ArrowRight'));
      h.clock.frame();
      assert.deepEqual(h.session.snapshot().digits, [1, 0, 0]);
      assert.equal(h.session.snapshot().selectedDigit, 0);
      h.clock.frame();
      assert.deepEqual(h.session.snapshot().digits, [1, 0, 0], 'consumed active key acts once while held');
    } finally { h.ctl.destroy(); }
  });

  // S14-08: MainActivity.dispatchKeyEvent DEX0x3d574 pc0x19 filters
  // unmapped UPs; MiniGame_KeyReleased0x53f5c clears any delivered key.
  it('an unconsumed instruction OK survives a mapped keyup and dismisses at Render', () => {
    for (const [released, cancels, popup] of [['5', true, -1], ['ArrowLeft', true, -1], ['0', true, -1], ['z', false, -1]]) {
      const h = harness();
      try {
        h.ctl.routeKeyEvent(key('5'));
        assert.equal(h.ctl.routeKeyUp(key(released)), cancels);
        h.clock.frame();
        assert.equal(h.session.snapshot().popup, popup);
      } finally { h.ctl.destroy(); }
    }
  });

  it('unused phone digits occupy the popup latch; unrelated browser keys and guards do not', () => {
    const h = harness();
    try {
      for (const event of [key('z'), key('5', { ctrlKey: true }), key('5', { altKey: true }),
        key('5', { metaKey: true }), key('5', { isComposing: true }), key('5', { target: { tagName: 'INPUT' } })]) {
        assert.equal(h.ctl.routeKeyEvent(event).handled, false);
        assert.equal(h.ctl._pendingNativeKey, null);
      }
      h.ctl.routeKeyEvent(key('0'));
      h.ctl.routeKeyEvent(key('Enter'));
      h.clock.frame();
      assert.equal(h.session.snapshot().popup, 0);
      h.ctl.routeKeyUp(key('0'));
      h.ctl.routeKeyEvent(key('5'));
      h.clock.frame();
      assert.equal(h.session.snapshot().popup, -1);
      h.ctl.routeKeyEvent(key('0'));
      h.clock.frame();
      assert.equal(h.ctl._pendingNativeKey, null, 'active KeyProc clears unsupported native digits');
    } finally { h.ctl.destroy(); }
  });

  it('stores normalized input, then derives its action from the render-time state', () => {
    const h = harness();
    try {
      h.ctl.confirm();
      const event = key('ArrowRight');
      h.ctl.routeKeyEvent(event);
      event.key = event.code = 'ArrowUp';
      h.session.dispatch({ type: 'selectDigit', index: 2 });
      h.clock.frame();
      assert.equal(h.session.snapshot().selectedDigit, 2, 'right applies to current column, not keydown column0');
      assert.deepEqual(h.session.snapshot().digits, [0, 0, 0], 'later event mutation cannot replace the stored key');
    } finally { h.ctl.destroy(); }
  });

  it('instruction key resumes the timer at the render head before mini Process and paint', () => {
    const h = harness();
    try {
      h.order.length = 0;
      h.ctl.routeKeyEvent(key('5'));
      h.clock.frame();
      assert.deepEqual(h.order, ['frame', 'dispatch', 'timer', 'tick', 'paint', 'didRender']);
      assert.deepEqual(h.pauses, [true, false]);
    } finally { h.ctl.destroy(); }
  });

  it('pause and destroy invalidate the pending key and stale scheduled callback', () => {
    const h = harness();
    h.ctl.routeKeyEvent(key('5'));
    h.ctl.pause();
    assert.equal(h.ctl._pendingNativeKey, null);
    assert.equal(h.ctl.routeKeyEvent(key('5')).handled, false);
    h.clock.frame();
    h.ctl.resume();
    h.clock.frame();
    assert.equal(h.session.snapshot().popup, 0);
    h.ctl.routeKeyEvent(key('5'));
    h.ctl.destroy();
    assert.equal(h.ctl._pendingNativeKey, null);
    h.clock.frame();
    assert.equal(h.session.snapshot().popup, 0);
  });

  for (const [id, mode] of [[6, false], [4, false], [5, false], [1, true]]) {
    it(`legacy immediate canary ID${id}, option${mode}`, () => {
      const h = harness({ id, nativeKeyRender: mode });
      try {
        assert.equal(h.ctl.nativeKeyRender, false);
        h.ctl.routeKeyEvent(key('5'));
        assert.equal(h.session.snapshot().popup, -1);
        assert.equal(h.paints.length, 1);
      } finally { h.ctl.destroy(); }
    });
  }

  it('semantic confirm stays immediate in the explicitly scoped adapter', () => {
    const h = harness();
    try {
      h.ctl.confirm();
      assert.equal(h.session.snapshot().popup, -1);
      assert.equal(h.paints.length, 1);
      assert.equal(h.ctl._pendingNativeKey, null);
    } finally { h.ctl.destroy(); }
  });

  for (const method of ['confirm', 'sync']) {
    it(`semantic ${method} ACK returns the native receipt before any new paint`, () => {
      const h = harness();
      try {
        h.ctl.confirm(); h.ctl.confirm();
        const paints = h.paints.length;
        h.order.length = 0;
        if (method === 'sync') h.session.dispatch({ type: 'confirm' });
        h.ctl[method]();
        assert.equal(h.paints.length, paints);
        assert.ok(!h.order.includes('paint') && !h.order.includes('tick') && !h.order.includes('didRender'));
        assert.equal(h.exits[0].result.outcome, 'failure');
        assert.equal(h.exits[0].receipt.boundary, 'semantic-action');
        assert.equal(h.exits[0].receipt.controller, h.ctl);
        assert.equal(h.clock.pending(), 0);
        h.ctl.sync();
        assert.equal(h.paints.length, paints, 'late sync cannot repaint a finished native ACK');
      } finally { h.ctl.destroy(); }
    });
  }

  it('timer expiry retains its separate completion path without a keyboard ACK receipt', () => {
    const h = harness();
    try {
      h.ctl.confirm();
      const before = h.paints.length;
      h.ctl.timeout();
      assert.equal(h.paints.length, before + 1);
      assert.equal(h.exits[0].result.outcome, 'timeout');
      assert.equal(h.exits[0].receipt, undefined);
    } finally { h.ctl.destroy(); }
  });
});

class ElementDouble {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.nodeType = 1;
    this.children = []; this.style = {}; this.listeners = []; this.attrs = new Map();
    this.textContent = ''; this.className = ''; this.disabled = false;
  }
  append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
  set innerHTML(value) { this.children = []; this.html = value; }
  get innerHTML() { return this.html ?? ''; }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.get(name) ?? null; }
  addEventListener(type, callback, opts = {}) { this.listeners.push({ type, callback, opts }); }
  emit(type, event = {}) {
    event.type = type; event.target ??= this;
    event.preventDefault ??= () => { event.prevented = true; };
    event.stopPropagation ??= () => { event.stopped = true; };
    for (const listener of [...this.listeners]) {
      if (listener.type === type && !listener.opts.signal?.aborted) listener.callback(event);
    }
    if (!event.stopped && this.parentNode) this.parentNode.emit(type, event);
    return event;
  }
  click() { if (!this.disabled) this.emit('click'); }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.width ?? 240, height: this.height ?? 400 }; }
}

function installDom(t) {
  const oldDocument = globalThis.document, oldWindow = globalThis.window;
  const document = new ElementDouble('document');
  document.createElement = (tag) => {
    const element = new ElementDouble(tag);
    if (tag !== 'canvas') return element;
    element.width = 0; element.height = 0; element.writes = 0;
    const ctx = { canvas: element,
      fillRect() { element.writes += 1; }, clearRect() { element.writes += 1; },
      drawImage() { element.writes += 1; }, putImageData() { element.writes += 1; },
      fillText() { element.writes += 1; }, strokeRect() { element.writes += 1; },
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      getImageData(x, y, w, h) { return this.createImageData(w, h); },
      measureText(text) { return { width: text.length * 8 }; }, save() {}, restore() {},
    };
    element.getContext = (kind) => kind === '2d' ? ctx : null;
    return element;
  };
  globalThis.document = document;
  globalThis.window = new ElementDouble('window');
  t.after(() => { globalThis.document = oldDocument; globalThis.window = oldWindow; });
  return document;
}

describe('mounted ID6 native ACK surface handoff', () => {
  for (const outcome of ['failure', 'success']) {
    it(`${outcome} ACK forwards the actual existing canvas with zero extra writes or timer reads`, (t) => {
      const doc = installDom(t), clock = schedulerClock(), container = doc.createElement('div');
      const session = createMiniGame(6);
      session.dispatch({ type: 'confirm' });
      if (outcome === 'success') session.dispatch({ type: 'setDigits', digits: [4, 1, 5] });
      session.dispatch({ type: 'confirm' });
      let timerReads = 0, exit = null;
      const handle = mountMiniGame(container, { session, nativeKeyRender: true, now: clock.now, scheduler: clock.scheduler,
        timerRemainingMs() { timerReads += 1; return 100000; },
        onExit(result, receipt) { exit = { result, receipt }; },
      });
      try {
        const canvas = handle.currentCanvas(), writes = canvas.writes, reads = timerReads;
        assert.equal(canvas.width, 240); assert.equal(canvas.height, 400);
        assert.ok(writes > 0 && reads > 0, 'mounted initial result popup actually used the canvas and timer');
        const before = session.snapshot();
        doc.emit('keydown', key('5', { target: doc.createElement('div') }));
        assert.deepEqual(session.snapshot(), before);
        assert.equal(canvas.writes, writes);
        assert.equal(exit, null);
        clock.frame();
        assert.equal(exit.result.outcome, outcome);
        assert.equal(exit.receipt.kind, 'native-key-render-exit');
        assert.equal(exit.receipt.boundary, 'scheduled-render');
        assert.equal(exit.receipt.session, session);
        assert.equal(exit.receipt.controller, handle.controller);
        assert.equal(exit.receipt.canvas, canvas);
        assert.equal(canvas.writes, writes, 'controller and view skip every ACK paint');
        assert.equal(timerReads, reads, 'ACK skips the timer painter tail');
        doc.emit('keyup', key('5'));
        clock.frame();
        assert.equal(canvas.writes, writes);
        assert.equal(clock.pending(), 0);
      } finally { handle.destroy(); }
    });
  }

  it('document capture owns native keys outside the panel and mapped releases from any target cancel them', (t) => {
    const doc = installDom(t), clock = schedulerClock(), container = doc.createElement('div');
    const handle = mountMiniGame(container, { id: 6, nativeKeyRender: true, now: clock.now, scheduler: clock.scheduler });
    try {
      const press = doc.emit('keydown', key('5', { target: doc.createElement('div') }));
      assert.equal(press.prevented, true); assert.equal(press.stopped, true);
      const unmapped = doc.emit('keyup', key('z', { target: doc.createElement('input') }));
      assert.notEqual(unmapped.stopped, true);
      assert.notEqual(handle.controller._pendingNativeKey, null);
      doc.emit('keyup', key('ArrowLeft', { target: doc.createElement('input') }));
      assert.equal(handle.controller._pendingNativeKey?.key, '5');
      clock.frame();
      assert.equal(handle.session.snapshot().popup, -1);
      const canvas = handle.currentCanvas();
      handle.destroy();
      const writes = canvas.writes;
      doc.emit('keydown', key('ArrowUp'));
      clock.frame();
      assert.equal(canvas.writes, writes, 'aborted capture does not revive the former owner');
    } finally { handle.destroy(); }
  });

  for (const value of ['Enter', ' ']) {
    it(`focused-button ${JSON.stringify(value)} uses the latch and prevents default click`, (t) => {
      const doc = installDom(t), clock = schedulerClock(), container = doc.createElement('div');
      const handle = mountMiniGame(container, { id: 6, nativeKeyRender: true, now: clock.now, scheduler: clock.scheduler });
      try {
        const press = doc.emit('keydown', key(value, { target: doc.createElement('button') }));
        assert.equal(press.prevented, true);
        assert.equal(press.stopped, true);
        assert.equal(handle.session.snapshot().popup, 0);
        clock.frame();
        assert.equal(handle.session.snapshot().popup, -1);
      } finally { handle.destroy(); }
    });
  }

  it('actual pointer result confirmation hands off its existing canvas without an ACK repaint', (t) => {
    const doc = installDom(t), clock = schedulerClock(), container = doc.createElement('div');
    const session = createMiniGame(6); session.dispatch({ type: 'confirm' }); session.dispatch({ type: 'confirm' });
    let exit = null;
    const handle = mountMiniGame(container, { session, nativeKeyRender: true, now: clock.now, scheduler: clock.scheduler,
      onExit(result, receipt) { exit = { result, receipt }; },
    });
    try {
      const canvas = handle.currentCanvas(), writes = canvas.writes, before = session.snapshot();
      canvas.emit('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
      assert.deepEqual(session.snapshot(), before); assert.equal(canvas.writes, writes); assert.equal(exit, null);
      clock.frame();
      assert.equal(exit.result.outcome, 'failure');
      assert.equal(exit.receipt.boundary, 'scheduled-render');
      assert.equal(exit.receipt.canvas, canvas);
      assert.equal(canvas.writes, writes);
      assert.equal(clock.pending(), 0);
    } finally { handle.destroy(); }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-minigame-outer-hud.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-minigame-outer-hud", async () => {
const root = fileURLToPath(new URL('..', __TESTS_URL));
const createDom = createMiniExitDomFactory(root);
const deco = { src: 'fake://hud/deco', width: 6, height: 9 };
const rule = { src: 'fake://hud/rule', width: 240, height: 10 };
const ui = [null, null, null, deco, rule];
const expectedDraws = [
  ...Array.from({ length: 16 }, (_, i) => [[deco.src, 4 + i * 15, 28], [deco.src, 4 + i * 15, 363]]).flat(),
  [rule.src, 0, 41], [rule.src, 0, 349],
];
const settle = () => new Promise(resolve => setImmediate(resolve));

function fixture(id, { suppliedUi = null } = {}) {
  const env = createDom({ imageDims: new Map([[deco.src, { w: 6, h: 9 }], [rule.src, { w: 240, h: 10 }]]) });
  const draws = [], queries = [], scheduler = { requests: 0, requestFrame() { return ++this.requests; }, cancelFrame() {} };
  const create = env.dom.document.createElement;
  env.dom.document.createElement = tag => {
    const element = create(tag);
    if (tag === 'canvas') element.getContext('2d').drawImage = (image, ...args) => draws.push({ canvas: element, image, args });
    return element;
  };
  const container = new env.support.El('div');
  const handle = mountMiniGame(container, {
    id, now: () => 0, scheduler, hudUi: suppliedUi,
    assets: {
      groupChildren(name) {
        queries.push(name);
        return name === 'p/_IMG_G_UI' ? ui.map(image => image && ({ src: image.src, format: 'gbm' })) : [];
      },
      sprite: () => null,
    },
  });
  const visibleCanvas = env.support.walk(container, node => node.tagName === 'CANVAS' && node.width === 240 && node.height === 400)[0];
  return { env, draws, queries, scheduler, handle, visibleCanvas,
    hudDraws() { return draws.filter(d => d.canvas === visibleCanvas && [deco.src, rule.src].includes(d.image.src)).map(d => [d.image.src, ...d.args]); },
    close() { handle.destroy(); env.restore(); },
  };
}

test('native outer art keeps all 32 ticks and both rules at exact integer coordinates', () => {
  const draws = [];
  const ctx = { fillStyle: 'sentinel', fillRect() {}, drawImage(image, ...args) { draws.push([image.src, ...args]); } };
  paintOuterBands(ctx, ui);
  assert.deepEqual(draws, expectedDraws);
  assert.equal(ctx.fillStyle, 'sentinel');
});

for (const id of [0, 1, 2, 3, 4, 5, 6]) {
  test(`mini ${id}: loads shared outer art and applies it without advancing the session`, async () => {
    const f = fixture(id);
    try {
      const before = f.handle.session.snapshot(), scheduled = f.scheduler.requests;
      let syncs = 0;
      const sync = f.handle.controller.sync.bind(f.handle.controller);
      f.handle.controller.sync = () => { syncs++; return sync(); };
      f.env.dom.flushImages(); await settle();
      assert.deepEqual(f.hudDraws(), expectedDraws, 'late art appears on the visible canvas');
      assert.equal(f.queries.filter(name => name === 'p/_IMG_G_UI').length, 1);
      assert.equal(syncs, 0, 'decode completion must not advance a visual frame');
      assert.equal(f.scheduler.requests, scheduled);
      assert.deepEqual(f.handle.session.snapshot(), before);
      f.draws.length = 0;
      f.handle.controller.sync();
      assert.deepEqual(f.hudDraws(), expectedDraws, 'the next regular paint retains the shared art');
    } finally { f.close(); }
  });
}

test('already decoded host HUD art is used immediately without fetching it again', () => {
  const f = fixture(2, { suppliedUi: ui });
  try {
    assert.deepEqual(f.hudDraws(), expectedDraws);
    assert.equal(f.queries.includes('p/_IMG_G_UI'), false);
  } finally { f.close(); }
});

test('late shared HUD decode never paints a destroyed minigame', async () => {
  const f = fixture(0);
  try {
    f.handle.destroy();
    f.draws.length = 0;
    f.env.dom.flushImages(); await settle();
    assert.deepEqual(f.draws, []);
  } finally { f.env.restore(); }
});

test('family art waits for the shared outer art: the first art-ready paint already carries ticks+rules', async () => {
  // Slate pieces resolve through the Image loader while the two outer
  // children hang on a deferred PNG fetch: the family must not paint its
  // art-ready frame until the outer art has joined the same ready gate.
  const slateSrc = (i) => `fake://slate/${i}`;
  const pngBytes = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10,
    0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 73, 69, 78, 68, 0, 0, 0, 0,
  ]);
  const prevFetch = globalThis.fetch;
  const prevBitmap = globalThis.createImageBitmap;
  const pendingFetches = [];
  globalThis.fetch = (url) => new Promise((resolve) => { pendingFetches.push({ url, resolve }); });
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 });
  const env = createDom({});
  const draws = [];
  const create = env.dom.document.createElement;
  env.dom.document.createElement = (tag) => {
    const element = create(tag);
    if (tag === 'canvas') element.getContext('2d').drawImage = (image, ...args) => draws.push({ canvas: element, image, args });
    return element;
  };
  const container = new env.support.El('div');
  const handle = mountMiniGame(container, {
    id: 3, now: () => 0,
    scheduler: { requestFrame() { return 1; }, cancelFrame() {} },
    assets: {
      timerStripReady: Promise.resolve(null),
      groupChildren(name) {
        if (name === 'p/_IMG_G_UI') {
          return [null, null, null,
            { src: 'fake://hud/deco.png', format: 'png' },
            { src: 'fake://hud/rule.png', format: 'png' }];
        }
        if (name === 'i/_IMG_M_3') return Array.from({ length: 9 }, (_, i) => ({ src: slateSrc(i), format: 'gbm' }));
        return [];
      },
      sprite: () => null,
    },
  });
  try {
    const visibleCanvas = env.support.walk(container, (node) => node.tagName === 'CANVAS' && node.width === 240 && node.height === 400)[0];
    assert.ok(visibleCanvas, 'slate frame canvas mounted');
    const batches = [];
    const sync = handle.controller.sync.bind(handle.controller);
    handle.controller.sync = () => {
      const mark = draws.length;
      const out = sync();
      batches.push(draws.slice(mark));
      return out;
    };
    env.dom.flushImages(); // slate pieces resolve; the outer PNG fetch stays pending
    await settle(); await settle(); await settle();
    assert.equal(pendingFetches.length, 2, 'both outer children still in flight');
    for (const f of pendingFetches.splice(0)) f.resolve({ ok: true, arrayBuffer: async () => pngBytes });
    await settle(); await settle(); await settle();
    const coords = (batch) => batch
      .filter((d) => d.canvas === visibleCanvas && d.args.length >= 2)
      .map((d) => [d.args[0], d.args[1]]);
    const slateBatches = batches.map(coords).filter((list) => list.some(([x, y]) => x === 60 && y === 127));
    assert.ok(slateBatches.length >= 1, 'family art painted at least once');
    const outerKeys = new Set(expectedDraws.map(([, x, y]) => `${x},${y}`));
    assert.equal(outerKeys.size, 34, '16x2 ticks plus 2 rules');
    const first = new Set(slateBatches[0].map(([x, y]) => `${x},${y}`));
    for (const key of outerKeys) assert.ok(first.has(key), `first art-ready paint carries outer draw ${key}`);
  } finally {
    handle.destroy();
    env.restore();
    if (prevFetch === undefined) delete globalThis.fetch;
    else globalThis.fetch = prevFetch;
    if (prevBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = prevBitmap;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
