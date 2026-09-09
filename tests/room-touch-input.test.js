/** PKG-C room touch input: integer touch space, map-rect rejection, EventMgr
 * softkey zones, gas-timer pause predicate, BACK-gesture table, margin clamp.
 *
 * Native basis: GameFrame_checkTouchPoint 0x3c700 / EventMgr_checkTouchPoint
 * 0x35788 (softkey zones MainFrame_checkPointSoftKey1 0x4dbcc /
 * checkPointSoftKey2 0x4db78), Cursor_forTouchMoveX/Y 0x31b3c/0x3109c,
 * Cursor_doingOkKey 0x309e4 -> GameFrame_TimerPause(1) at 0x30a44,
 * MainActivity.toWipiKey KEYCODE_BACK -> CLR -16, GameSurface.onTouchEvent
 * clamp, MainFrame_isPointInLine 0x4db1c (inclusive integer hit tests).
 * Tests drive the REAL exported app.js seams (no source-string checks).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { viewportGeometry } from '../src/render/viewport.js';
import { hitTestHudBottom } from '../src/render/native-hud.js';
import { isChoiceSoftkeyPoint, isSkipSoftkeyPoint } from '../src/game/native-choice-host.js';

const stubCanvas = (rect) => ({
  width: 240,
  height: 400,
  addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
  getBoundingClientRect: () => ({ ...rect }),
});
const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {},
  addEventListener() {}, querySelector: () => null,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const memoryStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};

async function importApp(rect = { left: 0, top: 0, width: 360, height: 600 }, cacheKey = '') {
  const canvas = stubCanvas(rect);
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => tag === 'canvas' ? stubCanvas(rect) : stubElement(),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
    activeElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park boot; helpers need no boot
  globalThis.localStorage = memoryStorage();
  return import(cacheKey ? `../src/app.js?room-touch=${cacheKey}` : '../src/app.js');
}

// Fake snapshots shaped like GameSession.snapshot() for the pure decisions.
const idleSnap = () => ({ error: null, wait: null, queue: [], skipping: false, popup: null, select: null });
const eventSnap = (wait, extra = {}) => ({
  error: null, wait, queue: [{ id: 1, pc: 0, length: 1 }], skipping: false, popup: null, select: null, ...extra,
});

test('R37 integer touch space: logical points are floored, no seam gap', async () => {
  const app = await importApp();
  // 1.5x canvas: clientX 195.9 -> raw 130.6, 196.8 -> raw 131.2; y 585 -> 390.
  const left = app.eventLogicalPoint({ clientX: 195.9, clientY: 585 });
  const right = app.eventLogicalPoint({ clientX: 196.8, clientY: 585 });
  assert.equal(left.x, 130);
  assert.equal(left.y, 390);
  assert.equal(right.x, 131);
  assert.equal(right.y, 390);
  assert.ok(Number.isInteger(left.x) && Number.isInteger(left.y));
  assert.ok(Number.isInteger(right.x) && Number.isInteger(right.y));
  // Approved ROP1-B145 (S19-01): strict upper bounds give '7'/chars x110..129,
  // make x=130 the 1-px consumed gap between icons, and keep x=131 as '9'/keywords.
  assert.deepEqual(hitTestHudBottom(129, left.y), { key: '7', action: 'chars' });
  assert.deepEqual(hitTestHudBottom(left.x, left.y), { consumed: true });
  assert.deepEqual(hitTestHudBottom(right.x, right.y), { key: '9', action: 'keywords' });
});

for (const [name, rect] of [
  ['identity', { left: 0, top: 0, width: 240, height: 400 }],
  ['scaled-offset', { left: 37, top: 29, width: 480, height: 800 }],
]) {
  test(`P1 integer pixel (147,226) survives the ${name} canvas transform`, async () => {
    // A fresh app module binds this test's canvas instead of a cached earlier rect.
    const app = await importApp(rect, name);
    const eventAt = (x, y) => ({
      clientX: rect.left + x * rect.width / 240,
      clientY: rect.top + y * rect.height / 400,
    });
    assert.deepEqual(app.eventLogicalPoint(eventAt(147, 226)), { x: 147, y: 226 });
    assert.deepEqual(app.eventLogicalPoint(eventAt(147.75, 225.75)), { x: 147, y: 225 });
  });
}

test('R13 tap window: scrolled wide maps stay tappable, bands/letterbox are out', async () => {
  await importApp();
  const { isWorldPointInDisplayedMap } = await import('../src/game/vm.js');
  const { screenToWorld } = await import('../src/render/viewport.js');
  // Regression fc-49 (map 7, 350 wide, camera x=55): logical (207,249) ->
  // world (262,152) must be IN. Native window is camera..camera+displayed
  // (forTouchMoveX 0x31b6c..0x31b8c, showW = FULL map width via
  // Map_getShowW 0x4ece4; moveDirectX 0x31b14 takes the world point).
  const wide = viewportGeometry(350, 206, 55, 0);
  assert.equal(wide.originX, -55);
  const regWorld = screenToWorld(207, 249, wide);
  assert.deepEqual(regWorld, { x: 262, y: 152 });
  const wideSnap = {
    viewport: { dims: { w: 350, h: 206 }, displayed: { w: 240, h: 206 } },
    camera: { x: 55, y: 0 },
  };
  assert.equal(isWorldPointInDisplayedMap(wideSnap, regWorld.x, regWorld.y), true);
  assert.equal(isWorldPointInDisplayedMap(wideSnap, 262.5, 152.6), true);
  // Whole visible strip tappable: left edge (world 55) and right edge (295).
  assert.equal(isWorldPointInDisplayedMap(wideSnap, 55, 100), true);
  assert.equal(isWorldPointInDisplayedMap(wideSnap, 295, 100), true);
  assert.equal(isWorldPointInDisplayedMap(wideSnap, 54, 100), false);
  assert.equal(isWorldPointInDisplayedMap(wideSnap, 296, 100), false);
  // Small map (176x206, camera 0): letterbox + HUD bands are OUT.
  const smallSnap = {
    viewport: { dims: { w: 176, h: 206 }, displayed: { w: 176, h: 206 } },
    camera: { x: 0, y: 0 },
  };
  const small = viewportGeometry(176, 206, 0, 0);
  assert.deepEqual(screenToWorld(120, 360, small), { x: 88, y: 263 }); // lower band
  assert.equal(isWorldPointInDisplayedMap(smallSnap, 88, 263), false);
  const topBand = screenToWorld(120, 30, small);
  assert.equal(isWorldPointInDisplayedMap(smallSnap, topBand.x, topBand.y), false);
  const margin = screenToWorld(10, 200, small);
  assert.equal(isWorldPointInDisplayedMap(smallSnap, margin.x, margin.y), false);
  // On-map tap: inside; edges inclusive.
  const onMap = screenToWorld(120, 200, small);
  assert.equal(isWorldPointInDisplayedMap(smallSnap, onMap.x, onMap.y), true);
  assert.equal(isWorldPointInDisplayedMap(smallSnap, 0, 0), true);
  assert.equal(isWorldPointInDisplayedMap(smallSnap, 176, 206), true);
  assert.equal(isWorldPointInDisplayedMap(smallSnap, 177, 206), false);
  assert.equal(isWorldPointInDisplayedMap(null, 10, 10), false);
  assert.equal(isWorldPointInDisplayedMap(smallSnap, NaN, 10), false);
});

test('R06+R32 EventMgr zone branch: SKIP right, inert left, skip consumes all', async () => {
  const app = await importApp();
  // Right SKIP zone covers the drawn 57x15 button plus the APK's two extra
  // rows above it: x183..239/y383..399 per Approved ROP1-B259 (S06-01).
  assert.equal(isSkipSoftkeyPoint(183, 385), true);
  assert.equal(isSkipSoftkeyPoint(197, 390), true);
  assert.equal(isSkipSoftkeyPoint(198, 383), true);
  assert.equal(isSkipSoftkeyPoint(237, 397), true);
  assert.equal(isSkipSoftkeyPoint(238, 398), true);
  assert.equal(isSkipSoftkeyPoint(239, 399), true);
  assert.equal(isSkipSoftkeyPoint(182, 390), false);
  assert.equal(isSkipSoftkeyPoint(218, 382), false);
  // The phase-9 choice MENU zone is the same drawn button in Pack 1.
  assert.equal(isChoiceSoftkeyPoint(183, 390), true);
  assert.equal(isChoiceSoftkeyPoint(239, 399), true);
  assert.equal(isChoiceSoftkeyPoint(182, 390), false);
  // Left '*' zone mirror (MainFrame_checkPointSoftKey1 0x4dbcc: 0..39/383..397 per Approved ROP1-B145).
  assert.equal(app.isLeftSoftkeyPoint(0, 383), true);
  assert.equal(app.isLeftSoftkeyPoint(39, 397), true);
  assert.equal(app.isLeftSoftkeyPoint(40, 398), false);
  assert.equal(app.isLeftSoftkeyPoint(41, 390), false);
  assert.equal(app.isLeftSoftkeyPoint(20, 382), false);
  // S06-01 (round 25): the grown zone applies only while the framed SKIP
  // button is painted, so these snaps carry the framed (mode 0) dialogue.
  const dialogue = eventSnap('dialogue', { dialogue: { mode: 0, face: null } });
  const popup = eventSnap('popup', { popup: { type: 2, id: 7 }, dialogue: { mode: 0, face: null } });
  // Right SKIP zone during a non-select wait: popup dismisses, else skip.
  assert.equal(app.eventZoneTapDecision({ x: 200, y: 390 }, dialogue), 'start-skip');
  assert.equal(app.eventZoneTapDecision({ x: 200, y: 390 }, popup), 'dismiss-popup');
  // Approved ROP1-B259 (S06-01): every pixel of the drawn box (x183..239,
  // y385..399) plus the APK's rows 383/384 routes to the soft key.
  for (const [x, y] of [[183, 385], [183, 399], [239, 385], [238, 398], [239, 399]]) {
    assert.equal(app.eventZoneTapDecision({ x, y }, dialogue), 'start-skip', `(${x},${y}) starts SKIP`);
    assert.equal(app.eventZoneTapDecision({ x, y }, popup), 'dismiss-popup', `(${x},${y}) dismisses the popup`);
  }
  assert.equal(app.eventZoneTapDecision({ x: 182, y: 390 }, dialogue), null);
  assert.equal(app.eventZoneTapDecision({ x: 219, y: 382 }, dialogue), null);
  // S06-01 (round 25): without a painted button the pre-B259 B145 zone
  // (x198..237, y383..397) applies; the grown-only strip stays ordinary OK.
  assert.equal(app.eventZoneTapDecision({ x: 183, y: 385 }, eventSnap('dialogue')), null);
  assert.equal(app.eventZoneTapDecision({ x: 200, y: 390 }, eventSnap('dialogue')), 'start-skip');
  assert.equal(app.eventZoneTapDecision({ x: 238, y: 398 }, eventSnap('dialogue')), null);
  // Approved ROP1-B92 (S05-16): the left '*' zone falls through to the
  // ordinary OK path instead of swallowing the tap.
  assert.equal(app.eventZoneTapDecision({ x: 20, y: 390 }, dialogue), null);
  assert.equal(app.eventZoneTapDecision({ x: 20, y: 390 }, popup), null);
  // Outside both zones: fall through to the ordinary OK path.
  assert.equal(app.eventZoneTapDecision({ x: 120, y: 200 }, dialogue), null);
  assert.equal(app.eventZoneTapDecision({ x: 120, y: 200 }, popup), null);
  // While skipping every tap is consumed (0x37914..0x37920).
  assert.equal(app.eventZoneTapDecision({ x: 120, y: 200 }, eventSnap('dialogue', { skipping: true })), 'consume');
  assert.equal(app.eventZoneTapDecision({ x: 200, y: 390 }, eventSnap('dialogue', { skipping: true })), 'consume');
  // Room idle keeps the ordinary softkey-band owner; select keeps choice routing.
  assert.equal(app.eventZoneTapDecision({ x: 200, y: 390 }, idleSnap()), null);
  assert.equal(app.eventZoneTapDecision({ x: 20, y: 390 }, idleSnap()), null);
  assert.equal(app.eventZoneTapDecision({ x: 200, y: 390 }, eventSnap('select', { select: { id: 1 } })), null);
});

test('S01-01 SKIP soft key after OK closes an acquisition popup starts skip like # (Approved ROP1-B227 parity)', async () => {
  const app = await importApp();
  // Native rule: EventMgr_closeEvtPopup 0x354dc stores 0xff to descriptor
  // +0x1c..+0x1e, so EventMgr_isNtPopup 0x35518..0x35524 is false from the
  // OK on; the SKIP-strip point then posts 0x23 via MainFrame_checkPointSoftKey
  // 0x4dc1c -> EventMgr_KeyPressed 0x379ac..0x379c4 and sets _bSkipEvent.
  // The port must route the closed-descriptor SKIP tap to start-skip while
  // a live descriptor still dismisses.
  // Fixture carries a framed textbox (S06-01: the grown zone applies only
  // while the SKIP button is painted); the real held flow is covered with
  // production snapshots in rop1-s01-01-held-skip-drain.test.js.
  const closed = eventSnap('popup', { popup: null, select: null, dialogue: { mode: 0, face: null } });
  const live = eventSnap('popup', { popup: { type: 2, id: 2 }, dialogue: { mode: 0, face: null } });
  // Live descriptor: unchanged dismissal.
  assert.equal(app.eventZoneTapDecision({ x: 220, y: 390 }, live), 'dismiss-popup');
  // Closed descriptor: SKIP tap starts the B227 skip drain like '#'.
  assert.equal(app.skipEntryAllows(closed), true);
  assert.equal(app.skipEntryAllows(live), false);
  assert.equal(app.eventZoneTapDecision({ x: 220, y: 390 }, closed), 'start-skip');
  assert.equal(app.eventZoneTapDecision({ x: 183, y: 385 }, closed), 'start-skip');
  assert.equal(app.eventZoneTapDecision({ x: 239, y: 399 }, closed), 'start-skip');
  // Zone discipline is unchanged in the closed interval.
  assert.equal(app.eventZoneTapDecision({ x: 182, y: 390 }, closed), null);
  assert.equal(app.eventZoneTapDecision({ x: 120, y: 200 }, closed), null);
  // Held skip still consumes; packs 2-6 keep the old dismissal.
  assert.equal(app.eventZoneTapDecision({ x: 220, y: 390 }, eventSnap('popup', { popup: null, select: null, skipping: true })), 'consume');
  assert.equal(app.eventZoneTapDecision({ x: 220, y: 390 }, closed, 2), 'dismiss-popup');
});

test('R07 gas timer pauses only on a real hotspot/item-use dispatch', async () => {
  const app = await importApp();
  // inspectAt shape { hit, dispatched }: dispatched hotspot pauses.
  assert.equal(app.shouldPauseTimerOnConfirm({ hit: { eventId: 3 }, dispatched: true }, { eventId: 3 }), true);
  // No-hit (0x30a48): never pauses.
  assert.equal(app.shouldPauseTimerOnConfirm({ hit: null, dispatched: false }, null), false);
  // Undispatched with a hit: never pauses.
  assert.equal(app.shouldPauseTimerOnConfirm({ hit: { eventId: 3 }, dispatched: false }, { eventId: 3 }), false);
  // useTransferredItemOn shape { slot, type, eventId, dispatched } + hit: pauses.
  assert.equal(
    app.shouldPauseTimerOnConfirm({ slot: 0, type: 1, eventId: 5, dispatched: true }, { eventId: 5 }),
    true,
  );
  assert.equal(app.shouldPauseTimerOnConfirm(null, { eventId: 5 }), false);
  assert.equal(app.shouldPauseTimerOnConfirm({ hit: { eventId: 3 }, dispatched: true }, null), false);
});

test('ROP1 native target hits pause even without dispatch while legacy confirms keep their dispatch gate', async () => {
  const app = await importApp();
  const result = { hit: { eventId: 3 }, dispatched: false };
  assert.equal(app.shouldPauseTimerOnConfirm(result, result.hit, { nativeRop1: true }), true);
  assert.equal(app.shouldPauseTimerOnConfirm(result, result.hit), false);
  assert.equal(app.shouldPauseTimerOnConfirm(result, result.hit, { nativeRop1: false }), false);
  assert.equal(app.shouldPauseTimerOnConfirm({ dispatched: false }, null, { nativeRop1: true }), false);
  assert.equal(app.shouldPauseTimerOnConfirm({ edge: 2, dispatched: true }, undefined, { nativeRop1: true }), false);
  assert.equal(app.shouldPauseTimerOnConfirm(null, result.hit, { nativeRop1: true }), false);
});

test('R35 BACK gesture dispatch table (CLR -16 semantics, never exit)', async () => {
  const app = await importApp();
  // Never anything on splash/title, halted, paused, or minigame screens.
  assert.equal(app.backGestureDecision({ screen: 'splash' }), 'ignore');
  assert.equal(app.backGestureDecision({ screen: 'title' }), 'ignore');
  assert.equal(app.backGestureDecision({ screen: 'game', halted: true, idle: true }), 'ignore');
  assert.equal(app.backGestureDecision({ screen: 'game', pausedHost: true, idle: true }), 'ignore');
  assert.equal(app.backGestureDecision({ screen: 'game', minigameOpen: true, idle: true }), 'ignore');
  // Inert while an event wait owns input (non-select 0x37920 pop).
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'dialogue' }), 'ignore');
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'delay' }), 'ignore');
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'popup' }), 'ignore');
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'dialogue', skipping: true }), 'ignore');
  // Unconfirmed choice -> restricted tab-1 notebook; room idle -> tab-0.
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'select', choicePending: true }), 'choice-menu');
  assert.equal(app.backGestureDecision({ screen: 'game', wait: null, idle: true }), 'room-menu');
  // Notebook owners cancel; quicksave/minimap keep their own -16 rules.
  assert.equal(app.backGestureDecision({ screen: 'game', wait: null, idle: true, menuOpen: true }), 'menu-cancel');
  assert.equal(
    app.backGestureDecision({ screen: 'game', wait: null, idle: true, secondaryOpen: true }),
    'secondary-cancel',
  );
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'dialogue', minimapOpen: true }), 'minimap-close');
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'dialogue', quickSaveOpen: true }), 'quicksave');
  // Other event waits (animation/fade/camera): inert like native -16.
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'animation' }), 'ignore');
});

test('R36 margin clamp: bezel touches clamp into the 240x400 frame', async () => {
  const app = await importApp();
  assert.deepEqual(app.clampTouchToFrame(-5, 410), { x: 0, y: 399 });
  assert.deepEqual(app.clampTouchToFrame(250, -3), { x: 239, y: 0 });
  assert.deepEqual(app.clampTouchToFrame(120.6, 200.2), { x: 120, y: 200 });
  assert.deepEqual(app.clampTouchToFrame(0, 0), { x: 0, y: 0 });
  assert.equal(app.clampTouchToFrame(NaN, 100), null);
  assert.equal(app.clampTouchToFrame(100, Infinity), null);
});

test('R61 ghost compat-click predicate: same-gesture touch click only', async () => {
  const app = await importApp();
  // Native single dispatch (MainFrame/EventMgr onHandleEvent 0x56964,
  // press/release only): the filter swallows exactly the compatibility
  // click of the touch the routing handled -- same point (sloppy),
  // same gesture (timely), never anything else.
  const { GHOST_CLICK_WINDOW_MS, GHOST_CLICK_SLOP_PX, shouldSwallowGhostClick: sw } = app;
  assert.equal(GHOST_CLICK_WINDOW_MS, 500);
  assert.equal(GHOST_CLICK_SLOP_PX, 24);
  const rec = { x: 300, y: 500, t: 1000 };
  // Same point, immediately after: the ghost of this very tap.
  assert.equal(sw(rec, { x: 300, y: 500 }, 1016), true);
  // Inclusive bounds: window edge and slop edge still swallow.
  assert.equal(sw(rec, { x: 300, y: 500 }, 1000 + GHOST_CLICK_WINDOW_MS), true);
  assert.equal(sw(rec, { x: 300 + GHOST_CLICK_SLOP_PX, y: 500 }, 1100), true);
  assert.equal(sw(rec, { x: 300, y: 500 - GHOST_CLICK_SLOP_PX }, 1100), true);
  // Past the window / outside the radius: a DIFFERENT gesture (e.g. a
  // genuine tap on a freshly mounted overlay control) keeps its click.
  assert.equal(sw(rec, { x: 300, y: 500 }, 1000 + GHOST_CLICK_WINDOW_MS + 1), false);
  assert.equal(sw(rec, { x: 300 + GHOST_CLICK_SLOP_PX + 1, y: 500 }, 1100), false);
  assert.equal(sw(rec, { x: 300, y: 500 + GHOST_CLICK_SLOP_PX + 1 }, 1100), false);
  // Clock never runs backwards.
  assert.equal(sw(rec, { x: 300, y: 500 }, 999), false);
  // No armed touch (desktop mouse click, DOM-control taps): never swallow.
  assert.equal(sw(null, { x: 300, y: 500 }, 1100), false);
  assert.equal(sw(rec, null, 1100), false);
  // Garbage in any coordinate or stamp rejects (never a swallowed click).
  assert.equal(sw({ x: NaN, y: 500, t: 1000 }, { x: 300, y: 500 }, 1100), false);
  assert.equal(sw({ x: 300, y: 500, t: 1000 }, { x: 300, y: Infinity }, 1100), false);
  assert.equal(sw(rec, { x: 300, y: 500 }, NaN), false);
});

test('P1 canvas choice tap routes by row: same-row confirms once, gaps miss', async () => {
  const app = await importApp();
  const { createNativeChoice } = await import('../src/ui/native-choice.js');
  const labels = ['이건 꿈이다', '아니, 현실이다'];
  const fresh = (id) => createNativeChoice({
    id, opcode: 51, labels, body: '...나는 생각했다.', quests: [1, 2], W: 240, H: 400,
  });
  const snap = fresh('select:0:21:63:7').snapshot();
  // M0F21 rows: 0:(32,149,176x20) 1:(32,176,176x20), 7px gap between.
  assert.equal(app.choiceTapRow(snap, 120, 155), 0);
  assert.equal(app.choiceTapRow(snap, 120, 186), 1);
  assert.equal(app.choiceTapRow(snap, 32, 149), 0); // inclusive edges
  assert.equal(app.choiceTapRow(snap, 32 + 176 - 1, 149 + 20 - 1), 0);
  assert.equal(app.choiceTapRow(snap, 32 + 176 - 1, 176 + 20 - 1), 1);
  // Approved ROP1-B28 (S10-08): unpainted fringe pixels miss
  assert.equal(app.choiceTapRow(snap, 32 + 176, 149 + 20), null);
  assert.equal(app.choiceTapRow(snap, 32 + 176, 176 + 20), null);
  assert.equal(app.choiceTapRow(snap, 31, 155), null);
  assert.equal(app.choiceTapRow(snap, 120, 170), null); // the 7px gap is inert
  assert.equal(app.choiceTapRow(snap, 10, 10), null); // margin miss
  assert.equal(app.choiceTapRow(null, 120, 155), null);
  assert.equal(app.choiceTapRow({}, 120, 155), null);
  assert.equal(app.choiceTapRow(snap, NaN, 155), null);
  assert.equal(app.choiceTapRow(snap, 120, Infinity), null);
  // Agreement with the controller's own loop across the whole band: with
  // selection 0, a row-1 hit selects, a row-0 hit confirms, a miss is none.
  for (let y = 140; y <= 205; y += 1) {
    for (const x of [31, 32, 120, 208, 209]) {
      const expect = app.choiceTapRow(snap, x, y);
      const res = fresh(`select:probe:${x}:${y}`).handleTap(x, y);
      if (expect === null) assert.equal(res.effect, 'none', `miss at ${x},${y}`);
      else if (expect === 0) assert.equal(res.effect, 'confirm', `row-0 hit confirms at ${x},${y}`);
      else assert.equal(res.effect, 'select', `row-1 hit selects at ${x},${y}`);
    }
  }
  // The single-confirm invariant the canvas branch relies on: once the
  // controller confirms (phase 8), a second confirm is ignored — so the
  // host must route a same-row tap to choiceConfirmRow BEFORE any
  // controller confirm, never after handleTap already confirmed (which
  // dropped the VM half and softlocked wait:select, P1-CHOICE-TOUCH).
  const once = fresh('select:once');
  assert.equal(once.handleTap(120, 155).effect, 'confirm');
  assert.equal(once.snapshot().phase, 8);
  assert.equal(once.handleKey('Enter').effect, 'ignored');
});

test('VF-02 canvas edge: exact right/bottom edge clamps into 0..239/0..399 like the bridge', async () => {
  // MainActivity$GameSurface.onTouchEvent clamps every touch to 0..239 /
  // 0..399 (const/16 #239/#399) before the game sees it. An
  // integer-aligned canvas rect with a tap exactly on the right/bottom
  // edge pixel must feed 239/399 to hit tests, never 240/400.
  const rect = { left: 0, top: 0, width: 240, height: 400 };
  const app = await importApp(rect, 'vf02-edge');
  assert.deepEqual(app.eventLogicalPoint({ clientX: 240, clientY: 200 }), { x: 239, y: 200 });
  assert.deepEqual(app.eventLogicalPoint({ clientX: 120, clientY: 400 }), { x: 120, y: 399 });
  assert.deepEqual(app.eventLogicalPoint({ clientX: 240, clientY: 400 }), { x: 239, y: 399 });
  // In-frame points are unchanged by the clamp.
  assert.deepEqual(app.eventLogicalPoint({ clientX: 0, clientY: 0 }), { x: 0, y: 0 });
  assert.deepEqual(app.eventLogicalPoint({ clientX: 239, clientY: 399 }), { x: 239, y: 399 });
  assert.deepEqual(app.eventLogicalPoint({ clientX: 147, clientY: 226 }), { x: 147, y: 226 });
});
