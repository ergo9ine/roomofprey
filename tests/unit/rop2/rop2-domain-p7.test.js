// Consolidated unit suite (9 source files): tests/unit/rop2/rop2-domain-p7.test.js
import { describe as __suiteDescribe } from 'node:test';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/core/patches/policy.js';
function withStrictOriginalRoP2(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}
import { ROP2_PACK } from '../../../src/game/registry.js';
import { getSwitchEvent, setEdgeMap, setSwitchEvent } from '../../../src/game/state.js';
import { createRoP2Boot, drainSkipDrive } from '../../../src/packs/rop2/host/boot.js';
import { rop2MiniStep } from '../../../src/packs/rop2/host/minigames.js';
import { createRop2HostState } from '../../../src/packs/rop2/host/state.js';
import { applyRoP2FrameRateIntent, getDefaultRoP2FrameSliceMs, getRoP2FrameSliceMs, installRoP2DefaultFrameRate, restoreRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs } from '../../../src/packs/rop2/core/cadence.js';
import { KEY } from '../../../src/packs/rop2/core/minigames/contract.js';
import { createMiniGame, stepMiniGame, SUC_SWITCH } from '../../../src/packs/rop2/core/minigames/index.js';
import { decodeRunSave, encodeRunSave } from '../../../src/packs/rop2/core/saves.js';
import { decodeRoP2Function, decodeRoP2FunctionBytes, loadRoP2Scenario } from '../../../src/packs/rop2/core/scenario.js';
import { rop2SkyIgnoresHash } from '../../../src/packs/rop2/core/sky.js';
import { getSwitchNpcRow, getSwitchSelect, setSwitchDoor, setSwitchNpcRow } from '../../../src/packs/rop2/core/state.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { describeRoP2TitleBannerDraw, paintRoP2TitleBanner, ROP2_TITLE_BANNER, rop2TitleArtY, rop2TitleBandPct, rop2TitleBannerPct, rop2TitleTextY } from '../../../src/packs/rop2/render/banner.js';
import { isRoP2GlyphPayload, ROPE2_NATIVE_METRICS } from '../../../src/packs/rop2/render/font.js';
import { roP2TimerReadout } from '../../../src/packs/rop2/render/room.js';
import { advanceMotion, cellHasDrawables, cellWordIndex, createLoadedMotionState, createMotionState, DRAW_FLAGS, drawSpriteCell, EFFECT_MODE, firstNonEmptyCell, firstParsedCell, getCell, getMaxFrame, IMAGE_CHILD_STRIDE, MOTION_HOLD, NARROW_OPS, nativeRoomDrawOrder, parseSpriteRecord, PART_ANCHOR, resolveDrawnCell, resolvePartImage, resolveRuntimeTarget, ROOM_DRAW_FLAGS, ROOM_DRAW_SEQUENCE, roomObjectDrawOrigin, simulateRuntimeCollision, sortByNativeDrawOrder, stepSprite } from '../../../src/packs/rop2/render/sprite.js';
import { DIALOGUE_MAX_LINES, DIALOGUE_WIDTH, drawRoP2Page, layoutRoP2Text, rop2HfGetWidth, rope2DialoguePage, splitRoP2Pages, tokenizeRoP2 } from '../../../src/packs/rop2/render/text.js';
import { ROP2_MINIMAP_FLOOR_BOUNDS } from '../../../src/packs/rop2/render/title.js';
import { imageChildAddress, imageOfDefinition, loadRoP2ParsedSprites, loadRoP2Sprites, overlayNamesForPlacement } from '../../../src/packs/rop2/resources/sprites.js';
import { createRoP2CreditsAdapter } from '../../../src/packs/rop2/ui/host/credits.js';
import { createRoP2GameOverAdapter } from '../../../src/packs/rop2/ui/host/gameover.js';
import { driveRoP2MovieSkip } from '../../../src/packs/rop2/ui/host/skip.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/ui/host/title.js';
import { createRoP2KeyLatch, rop2MiniGameKeyPressed, rop2MiniGameProcessFrame } from '../../../src/packs/rop2/ui/key-latch.js';
import { rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../../../src/packs/rop2/ui/keys.js';
import { ANCHOR_CENTER, applyAnchor } from '../../../src/platform/primitives/anchors.js';
import { ASCII_ROWS, createBitmapFont } from '../../../src/render/font.js';
import { rop2MapView, rop2WorldToScreen } from '../../../src/render/viewport.js';
import { ROP2_FAST_ENDINGS, ROP2_FAST_ROUTES } from '../../headless/rop2-fast-routes-data.mjs';
import { fastRouteSkipNeutrality, loadRoP2StagedModel, pumpMirror, roP2PackState } from '../../headless/rop2-scene-model.mjs';
import { buildHostHarness } from '../../helpers/rop2-host-test-harness.js';
import { createRealRoP2HostContext } from '../../helpers/rop2-mini-host.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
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

// --- tests/rop2-skip-neutrality.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-skip-neutrality", async () => {
/** RoP2 skip-drive bank neutrality lock (HONESTY pass, item 7b, no browser).
 *
 * The G6 fast lane's ONLY deviation from plain play is the real-time
 * throttle: the plan pump arms the game's own fixed skip flag
 * (`setSkipEvent` -> the base `tickSkipping` movieSkip policy) around each
 * verb drain, while selects/popups/minigame handoffs/gameover still stop and
 * are answered from the same pick FIFO. That makes the fast lane a valid
 * model-consistency regression lock ONLY if the skip pump is BANK-NEUTRAL.
 * This test pins it on the Node VM: every one of the 30 frozen fast plans is
 * replayed from its embedded checkpoint envelope twice — once with the skip
 * drive disarmed, once armed exactly like boot.js `pumpRoute` — and the
 * per-step run banks must be deep-equal.
 *
 * Missing-pack policy (HONESTY pass 7a): with the .analysis/rop2 source
 * corpus present, an unstaged public/assets2 FAILS (CI cannot silently
 * skip); with no corpus either, the skip is legitimate.
 */

const packState = roP2PackState();

function packDecision(t) {
  if (packState.staged) return true;
  if (packState.sourcePresent) {
    assert.fail(`RoP2 pack MUST be staged in this environment (source corpus present at .analysis/rop2/assets but public/assets2 is missing). ${packState.hint}`);
  }
  t.skip('RoP2 pack not staged and no source corpus present (dev checkout)');
  return false;
}

test('skip-drive neutrality: all 30 fast plans replay with byte-identical per-step banks armed vs disarmed', (t) => {
  if (!packDecision(t)) return;
  const model = loadRoP2StagedModel();
  assert.ok(model, 'staged scenario + content load through the genuine product readers');
  let comparedSteps = 0;
  for (const id of ROP2_FAST_ENDINGS) {
    const route = ROP2_FAST_ROUTES[id];
    assert.ok(route.plan.fast?.skip === true, `ending ${id}: the fast plan is skip-driven (this test is about that flag)`);
    const runs = fastRouteSkipNeutrality(model, route);
    assert.ok(runs.plain.length > 0 && runs.skip.length === runs.plain.length,
      `ending ${id}: both runs executed the same step count (${runs.skip.length} vs ${runs.plain.length})`);
    for (let i = 0; i < runs.plain.length; i += 1) {
      assert.deepEqual(runs.skip[i], runs.plain[i],
        `ending ${id}: step ${i} bank must be identical with the skip drive armed vs disarmed (skip-neutrality is the foundation of the fast lane)`);
      comparedSteps += 1;
    }
  }
  assert.ok(comparedSteps >= 30, `per-step banks compared across all 30 plans (${comparedSteps} steps)`);
});

test('skip-drive neutrality: pump entry never re-arms skip over yield/screenFx/credits parks (op54 boundary)', () => {
  // OP54 (vm.js case 54) clears +0x17 natively and parks 'screenFx' via
  // _parkCameraArm; timer-expiry endings #3/#6 enter F35/F27 through it.
  // Re-arming at pump entry tick-skipped the terminal dialogue unseen
  // (glyphs 0 with plan.fast.skip=true) -- the Node mirror pump must treat
  // it (and 'yield'/'credits') as a no-arm stop, exactly like boot.js
  // pumpRoute; behavior only, no source pinning.
  const fakeSession = (parkedWait) => {
    const calls = [];
    return {
      calls,
      wait: parkedWait, skipping: false, error: null, funcQueue: [{}], pendingRequest: null,
      setSkipEvent(v) { calls.push(['setSkipEvent', v]); this.skipping = v; },
      tick() {
        calls.push(['tick', this.skipping]);
        if (this.skipping) { this.wait = null; this.funcQueue = []; }
        else this.wait = 'dialogue';
      },
      advanceDialogue() { calls.push(['advanceDialogue']); this.wait = null; this.funcQueue = []; },
      dismissPopup() { this.wait = null; this.funcQueue = []; },
      respondSelect() { this.wait = null; this.funcQueue = []; },
      resolveMinigame() { this.wait = null; this.funcQueue = []; },
      resolveCredits() { calls.push(['resolveCredits', this.skipping]); this.wait = null; this.funcQueue = []; },
    };
  };
  for (const parkedWait of ['screenFx', 'yield']) {
    const session = fakeSession(parkedWait);
    pumpMirror(session, [], { skipArmed: true, limit: 50 });
    assert.ok(!session.calls.some(([name, v]) => name === 'setSkipEvent' && v === true),
      `${parkedWait}: pump entry must keep the script-cancelled skip cancelled`);
    assert.ok(session.calls.some(([name]) => name === 'advanceDialogue'),
      `${parkedWait}: the following dialogue must drain unskipped so it can be seen`);
    assert.equal(session.wait, null, `${parkedWait}: fake drain terminates at idle`);
  }
  const credits = fakeSession('credits');
  pumpMirror(credits, [], { skipArmed: true, limit: 50 });
  assert.deepEqual(credits.calls, [['resolveCredits', false]],
    'credits: the roll releases unskipped, exactly like the boot entry guard');
  assert.equal(credits.wait, null, 'credits: fake drain terminates at idle');
  const control = fakeSession(null);
  pumpMirror(control, [], { skipArmed: true, limit: 50 });
  assert.ok(control.calls.some(([name, v]) => name === 'setSkipEvent' && v === true),
    'control: a plain idle entry still arms the fast-forward');
  assert.equal(control.wait, null, 'control: fake drain terminates at idle');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-skip-pace.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-skip-pace", async () => {
/**
 * Tests for S01-02: Script interpreter action timing - skip pacing parity.
 *
 * Native ground (libroomofprey2.arm32):
 * - EventMgr_KeyPressed @0x3d378 (0x3d394-0x3d398):
 *   `moveq r3, #1; strbeq r3, [r6, #0x17]; b 0x3d2cc`
 *   Sets _bSkipEvent = 1 and returns immediately. Does NOT execute any VM ticks.
 * - EventMgr_Render @0x3fb08:
 *   `0x3fb5c: bl EventMgr_tickEvent` advances ONE event batch per scheduled 50ms frame.
 *   `0x3fb6c-0x3fb74: ldrb r3, [r6, #0x17]; cmp r3, #0; bne 0x3fc98`
 *   If _bSkipEvent != 0, exits immediately without drawing rooms, textboxes or sprites.
 * - EventMgr_onFunctions @0x3e9c0 / EventMgr_setEffectImage @0x3e8b0:
 *   - op11 (@0x3e9ac): bl freeAllSpr; mov r0, #0 -> returns 0 (yield) always.
 *   - op12 (@0x3e97c): mov r0, #0 -> returns 0 (yield) always.
 *   - op13 (@0x3e8e8): bl EventMgr_stopSkip (@0x3960c clears +0x17 to 0).
 *   - op14 (@0x3e930-0x3e974): mov r0, #1 -> routes to skip epilogue @0x3eb4c (returns 1 when skipping, 0 when not).
 * - Shipped Scene 0 Function 24 (opening cutscene):
 *   Starting at offset 17 (20-frame delay), skipping takes EXACTLY 9 frames to reach op13 (offset 186/191):
 *   Frame 1 stops at op12 (offset 77).
 *   Frames 2-8 stop at intermediate op12 and op11 yields (offsets 99, 121, 136, 140, 147, 162, 166).
 *   Frame 9 reaches op13 and clears skipping.
 */



const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (buf, va) => buf.readUInt32LE(va);

test('S01-02: native ARM disassembly verifies skip key and render timing', () => {
  // EventMgr_KeyPressed @0x3d378 '#': cmp r5, #0x23
  assert.equal(u32(P2BIN, 0x3d378), 0xe3550023, 'cmp r5, #0x23 @0x3d378');
  // 0x3d394: moveq r3, #1
  assert.equal(u32(P2BIN, 0x3d394), 0x03a03001, 'moveq r3, #1 @0x3d394');
  // 0x3d398: strbeq r3, [r6, #0x17]
  assert.equal(u32(P2BIN, 0x3d398), 0x05c63017, 'strbeq r3, [r6, #0x17] @0x3d398 (_bSkipEvent = 1)');

  // EventMgr_Render @0x3fb5c: bl EventMgr_tickEvent
  assert.equal(u32(P2BIN, 0x3fb5c), 0xebffffa8, 'bl EventMgr_tickEvent @0x3fb5c');
  // 0x3fb6c: ldrb r3, [r6, #0x17]
  assert.equal(u32(P2BIN, 0x3fb6c), 0xe5d63017, 'ldrb r3, [r6, #0x17] @0x3fb6c');
  // 0x3fb70: cmp r3, #0
  assert.equal(u32(P2BIN, 0x3fb70), 0xe3530000, 'cmp r3, #0 @0x3fb70');
  // 0x3fb74: bne #0x3fc98 (skip render exit)
  assert.equal(u32(P2BIN, 0x3fb74), 0x1a000047, 'bne 0x3fc98 @0x3fb74 (exit render without drawing)');

  // EventMgr_stopSkip @0x3960c: strb r3, [r2, #0x17]
  assert.equal(u32(P2BIN, 0x39620), 0xe5c23017, 'strb r3, [r2, #0x17] @0x39620 (_bSkipEvent = 0)');

  // op11 @0x3e9b0: mov r0, #0
  assert.equal(u32(P2BIN, 0x3e9b0), 0xe3a00000, 'mov r0, #0 @0x3e9b0 (op11 returns 0)');
  // op12 @0x3e9a4: mov r0, #0
  assert.equal(u32(P2BIN, 0x3e9a4), 0xe3a00000, 'mov r0, #0 @0x3e9a4 (op12 returns 0)');
  // op14 @0x3e970: mov r0, #1
  assert.equal(u32(P2BIN, 0x3e970), 0xe3a00001, 'mov r0, #1 @0x3e970 (op14 returns 1)');
});

function loadTestScenario() {
  const mapsPath = fs.existsSync(path.join(ROOT, 'public', 'assets2', 'maps.json'))
    ? path.join(ROOT, 'public', 'assets2', 'maps.json')
    : path.join(ROOT, '.analysis', 'rop2', 'assets', 'maps.json');
  const maps = JSON.parse(fs.readFileSync(mapsPath, 'utf8'));
  const scenario = loadRoP2Scenario(maps);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  return new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }], [43, { w: 240, h: 400 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
}

test('S01-02: Scene 0 Function 24 requires exactly 9 interpreter frames to reach op13', () => {
  const session = loadTestScenario();
  session.loadMap(0);

  // Advance opening until it parks on function 24's 20-frame delay
  while (session.wait !== 'delay') session.tick();
  assert.equal(session.wait, 'delay');

  session.setSkipEvent(true);
  assert.equal(session.skipping, true);

  const perFrameWait = [];
  const perFramePc = [];
  let frameCount = 0;

  while (session.skipping) {
    frameCount++;
    session.tick();
    perFrameWait.push(session.wait);
    perFramePc.push(session.funcQueue[0]?.pc);
  }

  // Exactly 9 frames are required in native ARM (verify02-native.json)
  assert.equal(frameCount, 9, 'Scene 0 f24 delay requires exactly 9 frames to reach op13');
  // Frames 1-8 all stop on yield (op12/op11)
  assert.deepEqual(perFrameWait.slice(0, 8), Array(8).fill('yield'), 'frames 1-8 yield on op12/op11');
  // Frame 9 executes op13 which clears skipping
  assert.equal(session.skipping, false, 'frame 9 op13 clears skipping');
  // PC progression matches native f24 opcodes (offsets 77, 99, 121, 136, 140, 147, 162, 166, 191)
  assert.deepEqual(perFramePc, [19, 22, 25, 28, 29, 31, 35, 37, 41]);
});

test('S01-02: driveRoP2MovieSkip advances at most one native event batch per call', () => {
  const session = loadTestScenario();
  session.loadMap(0);

  while (session.wait !== 'delay') session.tick();
  assert.equal(session.wait, 'delay');

  // Single press / frame call
  const out1 = driveRoP2MovieSkip(session);
  assert.equal(out1.steps, 1, 'one call advances exactly 1 native event batch');
  assert.equal(out1.wait, 'yield', 'stopped at op12 yield without synchronous draining');
  assert.equal(out1.skipping, true, 'skip holds for subsequent frames');
  assert.equal(out1.idle, false);

  // Next frame call
  const out2 = driveRoP2MovieSkip(session);
  assert.equal(out2.steps, 1, 'subsequent frame advances 1 batch');
  assert.equal(out2.wait, 'yield');
  assert.equal(out2.skipping, true);
});

test('S01-02: drainSkipDrive does not synchronously drain post-stop effects', () => {
  const session = loadTestScenario();
  session.loadMap(0);

  while (session.wait !== 'dialogue') session.tick();
  assert.equal(session.wait, 'dialogue');

  // Under dialogue skip, reaching op13 stops without burning subsequent effect frames
  const driven = drainSkipDrive(session);
  assert.equal(driven.skipping, false, 'skip flag cleared at op13');
  // The wait immediately after op13 is 'yield' (not synchronously drained to idle or dialogue)
  assert.equal(session.wait, 'yield', 'post-stop yield wait is preserved across real frames');
});

function setupSkipPaceHost(latchOverrides = {}) {
  const session = loadTestScenario();
  session.loadMap(0);
  while (session.wait !== 'delay') session.tick();
  assert.equal(session.wait, 'delay');
  assert.equal(session.funcQueue[0].pc, 4);
  assert.equal(session.funcQueue[0].instructions[4].offset, 19);

  const canvas = { dataset: {} };
  const rop2KeyLatch = createRoP2KeyLatch();
  const rop2 = { session, advanceRoomTick: () => false };
  const rop2Host = {
    title: { tick() {} },
    select: { tick() {} },
    acquisition: { tick() {} },
    gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    audio: { noteGesture() {}, handle() {} },
  };
  const rop2Hud = {
    eventZones: {
      left: { x0: 0, x1: 40, y0: 383, y1: 398 },
      right: { x0: 198, x1: 238, y0: 383, y1: 398 },
    },
  };
  const factory = buildHostHarness(latchOverrides);
  const host = factory(
    rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
    { isOpen: () => false }, { open: false }, 0, rop2SkyIgnoresHash, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent
  );

  return { session, host, rop2KeyLatch, canvas };
}

test('S01-02: host key and touch skip arming executes zero input-time ticks and one scheduled tick', async () => {
  const routerSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'host', 'input-router.js'), 'utf8');
  const armStart = routerSrc.indexOf('async function rop2MovieSkipArm(');
  assert.ok(armStart >= 0, 'rop2MovieSkipArm lives in the input router');
  const armBody = routerSrc.slice(armStart, routerSrc.indexOf('async function handleRoP2SoftkeyTap(', armStart));
  assert.doesNotMatch(armBody, /driveRoP2MovieSkip\s*\(/, 'rop2MovieSkipArm never calls driveRoP2MovieSkip synchronously');
  assert.doesNotMatch(routerSrc, /driveRoP2MovieSkip\s*\(/, 'the host input router never imports the skip drive');

  // 1. Production keydown '#' through actual onKeydown and rop2GameSlice
  {
    const { session, host } = setupSkipPaceHost();
    const mainFrameAtInput = session.gameFrameCount;

    // Keydown '#' arrives at input time
    host.onKeydown({ key: '#', target: null, preventDefault() {}, stopPropagation() {} });
    assert.equal(session.skipping, true, 'skip is armed on the session');
    assert.equal(session.wait, 'delay', 'wait is untouched at input time (zero ticks)');
    assert.equal(session.funcQueue[0].pc, 4, 'f24 byte 19 unchanged at input time');
    assert.equal(session.gameFrameCount, mainFrameAtInput, 'MainFrame untouched at input time');

    // Scheduled outer frame (rop2GameSlice) services the first batch
    host.rop2GameSlice();
    assert.equal(session.wait, 'yield', 'scheduled frame advanced to op12 yield');
    assert.equal(session.funcQueue[0].instructions[session.funcQueue[0].pc].offset, 77, 'first batch reaches byte 77');
    assert.equal(session.gameFrameCount, mainFrameAtInput + 1, 'one MainFrame increment on scheduled frame');

    // Walk all remaining 8 batch boundaries through rop2GameSlice
    const boundaries = [99, 121, 136, 140, 147, 162, 166, 191];
    for (const b of boundaries) {
      host.rop2GameSlice();
      const curIns = session.funcQueue[0]?.instructions[session.funcQueue[0]?.pc];
      assert.equal(curIns.offset, b, `reached batch boundary ${b}`);
    }
    assert.equal(session.skipping, false, 'op13 at byte 191 cleared skipping');
  }

  // 2. Queued touch right softkey through routeRoP2LogicalTap and rop2GameSlice
  {
    const { session, host, rop2KeyLatch } = setupSkipPaceHost();
    const mainFrameAtInput = session.gameFrameCount;

    // Tap right softkey arrives at input time (220, 390)
    await host.routeRoP2LogicalTap(220, 390);
    assert.equal(session.skipping, false, 'touch press does not arm skip at input time');
    assert.equal(session.wait, 'delay', 'wait untouched at tap time');
    assert.equal(session.funcQueue[0].pc, 4, 'f24 byte 19 unchanged at tap time');
    assert.equal(session.gameFrameCount, mainFrameAtInput, 'MainFrame untouched at tap time');
    assert.deepEqual(rop2KeyLatch.touch, { x: 220, y: 390 }, 'touch point latched in production latch.touch');

    // Scheduled outer frame consumes touch at frame head, arms skip, and runs one tick
    host.rop2GameSlice();
    await Promise.resolve(); // flush async rop2EventTouchFrame
    assert.equal(rop2KeyLatch.touch, null, 'production latch.touch consumed at frame head');
    assert.equal(session.skipping, true, 'skip armed by frame head');
    assert.equal(session.wait, 'yield');
    assert.equal(session.funcQueue[0].instructions[session.funcQueue[0].pc].offset, 77, 'reaches byte 77 on scheduled frame');
    assert.equal(session.gameFrameCount, mainFrameAtInput + 1, 'one MainFrame increment on scheduled frame');

    // Walk remaining 8 batch boundaries
    const boundaries = [99, 121, 136, 140, 147, 162, 166, 191];
    for (const b of boundaries) {
      host.rop2GameSlice();
      const curIns = session.funcQueue[0]?.instructions[session.funcQueue[0]?.pc];
      assert.equal(curIns.offset, b, `reached batch boundary ${b}`);
    }
    assert.equal(session.skipping, false, 'op13 at byte 191 cleared skipping');
  }

  // 3. Killer check: Mutant that doubles VM tick in rop2GameSlice MUST FAIL
  {
    const { session: mSession, host: mHost } = setupSkipPaceHost();
    const origVmFn = mHost.c.rop2VmFn;
    mHost.c.rop2VmFn = (name) => {
      const origFn = origVmFn(name);
      if (name !== 'tick') return origFn;
      return function doubledTick(...args) {
        origFn.apply(this, args);
        return origFn.apply(this, args);
      };
    };

    mHost.onKeydown({ key: '#', target: null, preventDefault() {}, stopPropagation() {} });
    mHost.rop2GameSlice();
    // Under doubled tick, scheduled frame reaches byte 99 instead of byte 77!
    const offset = mSession.funcQueue[0]?.instructions[mSession.funcQueue[0]?.pc]?.offset;
    assert.equal(offset, 99, 'MUTANT KILLED: doubled tick jumped past byte 77 to byte 99!');
  }

  // 4. Killer check: Production-latch mutant (dropping touches via c.setTouchPoint => false) MUST FAIL
  {
    const { session: mTouchDropSession, host: mTouchDropHost, rop2KeyLatch: mTouchDropLatch } = setupSkipPaceHost(
      { setTouchPoint: () => false }
    );
    await mTouchDropHost.routeRoP2LogicalTap(220, 390);
    assert.equal(mTouchDropLatch.touch, null, 'mutant dropped touch point');
    mTouchDropHost.rop2GameSlice();
    await Promise.resolve();
    // Under touch-drop mutant, skip is NOT armed and f24 stays at byte 19 (does not reach byte 77)
    assert.equal(mTouchDropSession.skipping, false, 'MUTANT KILLED: touch-drop mutant did not arm skip!');
    assert.equal(mTouchDropSession.funcQueue[0].instructions[mTouchDropSession.funcQueue[0].pc].offset, 19, 'MUTANT KILLED: touch-drop mutant did not reach byte 77!');
  }

  // 5. Negative control: eager skip ticking around the real rop2MovieSkipArm
  {
    const { session, host } = setupSkipPaceHost();
    assert.equal(session.funcQueue[0].pc, 4, 'delay starts on op12 byte 19');

    await host.c.rop2MovieSkipArm(session.snapshot());
    assert.equal(session.funcQueue[0].pc, 4, 'real rop2MovieSkipArm leaves PC at op12 byte 19');

    const eagerArm = async (snap) => {
      await host.c.rop2MovieSkipArm(snap);
      session.tick(50);
    };

    // Under eager skip arm, PC moves eagerly at input time
    await eagerArm(session.snapshot());
    assert.notEqual(session.funcQueue[0].pc, 4, 'eager skip arm incorrectly moved PC at input time');
    assert.equal(session.funcQueue[0].pc, 19, 'eager skip arm jumped to byte 77 at input time');
  }

  // 6. Production host wiring assertions in the modular input router
  assert.match(
    routerSrc,
    /if \(!hashSnap \|\| hashSnap\.error \|\| hashSnap\.skipping === true\) return false;[\s\S]*?void c\.rop2MovieSkipArm\(hashSnap\)/,
    'input-router keydown # invokes c.rop2MovieSkipArm'
  );
  assert.match(
    routerSrc,
    /if \(isPointInRoP2Zone\(hudEvent\.right, lx, ly\)\) \{[\s\S]*?return c\.rop2MovieSkipArm\(snap\);/,
    'input-router touch right softkey invokes c.rop2MovieSkipArm'
  );
});

test('S18-03: skipped event frames charge the running chapter countdown in wall time', async () => {
  // Native ground (libroomofprey2.arm32):
  // - GameFrame_getCurRemainTime @0x43058: when G[0x28]==0 (@0x43060-0x4306c),
  //   remain = G[0x10]+G[0x18]-G[0x20]-MC_knlCurrentTime() (@0x4308c-0x430b8),
  //   pure wall-clock without consulting _bSkipEvent (em[0x17]).
  // - EventMgr_KeyPressed '#' arm (@0x3d378-0x3d398) sets em[0x17]=1 only and
  //   none of the 18 GameFrame_TimerPause @0x430c0 callers sit on movieSkip.
  assert.equal(u32(P2BIN, 0x43060), 0xe5d03028, 'ldrb r3, [r0, #0x28] @0x43060 (only G[0x28] gates remain)');
  assert.equal(u32(P2BIN, 0x43094), 0xeb00dab4, 'bl MC_knlCurrentTime @0x43094');
  assert.equal(u32(P2BIN, 0x430ac), 0xe0522000, 'subs r2, r2, r0 @0x430ac (live wall time subtracted)');

  function setupScene126AtPostTimerDialogue() {
    const session = loadTestScenario();
    session.loadMap(126); // chunk 0 runs pre-timer dialogues -> op28[3] (180 s chapter timer, unpaused) -> op43[255,10]

    const canvas = { dataset: {} };
    const rop2KeyLatch = createRoP2KeyLatch();
    const rop2 = { session, advanceRoomTick: () => false };
    const rop2Host = {
      title: { tick() {} },
      select: { tick() {} },
      acquisition: { tick() {} },
      gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
      credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
      audio: { noteGesture() {}, handle() {} },
    };
    const rop2Hud = {
      eventZones: {
        left: { x0: 0, x1: 40, y0: 383, y1: 398 },
        right: { x0: 198, x1: 238, y0: 383, y1: 398 },
      },
    };
    const host = buildHostHarness()(
      rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
      { isOpen: () => false }, { open: false }, 0, rop2SkyIgnoresHash, { isCurrent: () => true }, 1,
      rop2NativeKeyForBrowserKey, rop2KeyIntent,
    );
    host.setSliceMs(52);

    let guard = 0;
    while (!(session.game.timer2.limitMs === 180000 && session.wait === 'dialogue')) {
      if (guard++ > 500) throw new Error(`Scene 126 did not reach post-timer dialogue (wait=${session.wait})`);
      if (session.wait === 'dialogue') {
        session.advanceDialogue();
      } else {
        host.rop2GameSlice(52);
      }
    }
    assert.equal(session.game.timer2.limitMs, 180000, 'Scene 126 op28[3] armed 180 s chapter timer');
    assert.equal(session.game.timer2.paused, false, 'chapter timer remains unpaused at Scene 126 op43[255,10]');
    return { session, host };
  }

  // 1) Key '#' over Scene 126 dialogue: every skipped event frame charges 52 ms to BOTH playTimeMs and timer2.elapsedMs.
  {
    const { session, host } = setupScene126AtPostTimerDialogue();
    const playBefore = session.game.playTimeMs;
    const chapterBefore = session.game.timer2.elapsedMs;

    host.onKeydown({ key: '#', target: null, preventDefault() {}, stopPropagation() {} });
    assert.equal(session.skipping, true, 'real onKeydown # raises _bSkipEvent');
    assert.equal(session.game.timer2.elapsedMs, chapterBefore, 'no input-time charge');

    let skipFrames = 0;
    while (session.skipping) {
      if (skipFrames > 50) throw new Error('skip loop did not terminate');
      const prevChapter = session.game.timer2.elapsedMs;
      const prevPlay = session.game.playTimeMs;
      host.rop2GameSlice(52);
      skipFrames += 1;
      assert.equal(session.game.playTimeMs - prevPlay, 52, `skip frame ${skipFrames} charges playTimeMs`);
      assert.equal(session.game.timer2.elapsedMs - prevChapter, 52, `skip frame ${skipFrames} charges chapter timer2.elapsedMs`);
    }
    assert.ok(skipFrames >= 1, 'Scene 126 chunk 0 ran at least one skipped event frame');
    assert.equal(session.game.timer2.elapsedMs - chapterBefore, skipFrames * 52,
      'skipped event frames charge full wall time to the running chapter timer');
    assert.equal(session.game.playTimeMs - playBefore, skipFrames * 52);
  }

  // 2) Right-softkey SKIP tap (220, 390) over Scene 126 dialogue also charges the skipped frame.
  {
    const { session, host } = setupScene126AtPostTimerDialogue();
    const chapterBefore = session.game.timer2.elapsedMs;
    await host.routeRoP2LogicalTap(220, 390);
    host.rop2GameSlice(52);
    await Promise.resolve();
    assert.equal(session.game.timer2.elapsedMs - chapterBefore, 52,
      'softkey-skipped event frame charges 52 ms to the running chapter timer');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-sprite-fidelity.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-sprite-fidelity", async () => {
/** GAME-PACK 2 (RoP2) SPRITE / SCENE RENDER FIDELITY oracles.
 *
 * Pins the RENDER semantics (not the proven record grammar) against the
 * binary, each rule cited to a symbol + hex address in
 * `.analysis/rop2/native/assets/guest/libroomofprey2.arm32`:
 *
 *   Objects_drawObject @0x6d6b4  kind-3 room sprites (cell at record+0x44,
 *     0x6d7cc/0x6d7f4, advance EVERY frame 0x6d820-0x6d830, end-freeze
 *     0x6d84c-0x6d870) and kind-1 overlays/cursors (cell at desc+0x1A,
 *     0x6d948, advance GATED by MainFrame_Get()->counter bit0
 *     0x6d97c-0x6d9a8 -> once every 2nd frame; counter at 0x5bfa4-0x5bfb4,
 *     end sets hold WITHOUT counter rewrite 0x6d9e0-0x6d9ec -> loops).
 *   hold byte desc+0x19: 0 end-detect, 1 loader-loop (Objects_loadObject
 *     writes 1 for every placed object: 0x6de0c kind-1, 0x6e1cc kind-3),
 *     0xFF frozen (0x6d81c). Reset path Objects_setMotion @0x6d2b4
 *     (+0x17=action, +0x19=hold, +0x1A=0, record+0x44=0).
 *   Out-of-range action: Objects_drawObject returns BEFORE the draw and
 *   before the store/advance (0x6d7a0-0x6d7c0).
 *   SP_drawSprite @0x71fc4: clamp to cell 0 (0x72024-0x72058), s8
 *   maxFrame (SP_getMaxFrame @0x719b4 `ldrb/sub#1/lsl#0x18/asr#0x18`),
 *   calloc-zero cell word = blob offset 0 = the record's FIRST parsed cell
 *   (0x72050-0x720b0 + grammar §0), sequential part loop (0x72210-0x72304),
 *   0x7F skip consumes 4B emits nothing (0x7221c-0x72224),
 *   `images[b0&0x1F] + child*16` sticky (0x72244-0x72294), narrow ops
 *   0->DM_DrawImage flip 0x10 + anchor 0x12 / 1->Mirror 8 / 2,3->Mirror 4
 *   (0x72274-0x72284,
 *   0x72360), wide -> DM_DrawEffect mode {0:0x10,1:8,2/3:4} scale p8>>2
 *   args p4<<2/p5<<2/p6<<1/p7 (0x72114-0x721a0).
 *   Map_drawMap @0x5f0a8 order: bgFill (0x5f0d0) -> bgi (Map_drawMapImg
 *   0x5f1e0) -> def list = sprites+doors, s16-y ascending (walk 0x5f1f0,
 *   sort key node+2 0x5b194-0x5b1f0) -> top list = overlays (0x5f4b8) ->
 *   fgi (0x603f8) / mask+cursor (0x603ac/0x5f6e4) -> effects.
 *   Sprite origin = u16 world + s8 mapState+0x22/0x23 + (showX-camX,
 *   showY-camY): 0x5f190-0x5f198 + 0x5f338-0x5f354, Map_getShowX [ms+8]
 *   @0x5cfec, Map_getCameraX [ms+0x14] @0x5d0c4 (same in Cursor_drawCursor
 *   0x30ee8-0x30f78).
 *
 * All sprite geometry comes from NUMERIC dimensions in
 * `public/assets2/manifest.json` (imageIds -> width/height); no image bytes
 * are ever read. Wire bytes are re-synthesized from the byte-verified part
 * dumps (`parsed-raw.json`) and SHA-256-pinned against `sprites-parsed.json`
 * before use, so every test runs on genuine record bytes.
 */


const specDir = fileURLToPath(new URL('../.analysis/rop2/spec-sprites/', __TESTS_URL));
const parsed = JSON.parse(fs.readFileSync(specDir + 'sprites-parsed.json', 'utf8'));
const rawDump = JSON.parse(fs.readFileSync(specDir + 'parsed-raw.json', 'utf8'));
const maps = JSON.parse(fs.readFileSync(
  fileURLToPath(new URL('../.analysis/rop2/assets/maps.json', __TESTS_URL)), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(
  fileURLToPath(new URL('../public/assets2/manifest.json', __TESTS_URL)), 'utf8'));

const byName = new Map(parsed.sprites.map((s) => [s.name, s]));
const byte = (v) => (v < 0 ? v + 256 : v);

/** Rebuild one definition's exact wire bytes from the byte-verified dump. */
function synthesizeRecordBytes(def) {
  const raw = rawDump[def.name];
  assert.ok(raw, `parsed-raw.json has ${def.name}`);
  const out = [];
  out.push(def.header.flagsByte, ...def.header.table, def.header.actionCount);
  for (let g = 0; g < def.actions.length; g += 1) {
    const act = def.actions[g];
    out.push(byte(act.dirCount));
    if (act.empty) continue;
    for (let j = 0; j < act.dirs.length; j += 1) {
      const dir = act.dirs[j];
      out.push(dir.cellCount);
      for (let k = 0; k < dir.cells.length; k += 1) {
        const cell = dir.cells[k];
        out.push(byte(raw.actions[g][j][k].F));
        for (const part of raw.actions[g][j][k].parts) {
          for (let q = 0; q < part.hex.length / 2; q += 1) {
            out.push(parseInt(part.hex.slice(q * 2, q * 2 + 2), 16));
          }
        }
        if (def.header.hasCollision) {
          out.push(byte(cell.box.colX));
          if (cell.box.colX !== -1) out.push(byte(cell.box.colY), byte(cell.box.colW), byte(cell.box.colH));
        }
      }
    }
  }
  const bytes = Uint8Array.from(out);
  assert.equal(bytes.length, def.byteLength, `${def.name} byte length`);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), def.sha256,
    `${def.name} sha256 (wire bytes are the genuine record)`);
  return bytes;
}

function parsedRecord(name) {
  return parseSpriteRecord(synthesizeRecordBytes(byName.get(name)), name);
}

/** `SP_loadSprite` caller image array from NUMERIC manifest dims only. */
function manifestImages(defName) {
  const containerName = imageOfDefinition(defName);
  const rec = manifest.records.find((r) => r.name === containerName);
  assert.ok(rec, `${defName}: paired container ${containerName} not in manifest`);
  const children = rec.imageIds.map((id) => {
    const img = manifest.images.find((i) => i.id === id);
    assert.ok(img, `${containerName}: image ${id} not in manifest`);
    return { id, width: img.width, height: img.height };
  });
  return { containerName, images: [{ children }] };
}

/* ===================================================== tick rate / advance */

test('kind-3 room sprite advances EVERY frame and loops at the loader hold (0x6d820-0x6d830, hold=1 @0x6e1cc)', () => {
  const record = parsedRecord('s/SPR_EVT_29');
  const { images } = manifestImages('s/SPR_EVT_29');
  assert.equal(getMaxFrame(record, 0, 0), 7, 'cellCount 8 -> s8 maxFrame 7 (SP_getMaxFrame 0x719b4)');
  const state = createLoadedMotionState();
  assert.deepEqual(state, { cell: 0, hold: MOTION_HOLD.LOADER }, 'loader default hold byte = 1');
  const cells = [];
  const effectArg6 = [];
  for (let t = 0; t < 18; t += 1) {
    const frame = stepSprite(record, state, images, { kind: 'object', x: 10, y: 20 });
    assert.equal(frame.skipped, false);
    cells.push(frame.drawnCell);
    assert.equal(frame.parts.length, 1, 'every EVT_29 cell is one wide part');
    // cells are distinguishable by p6 (0x1e,0x3c,...): effectArgs = p5,p6,p7,p8
    const [part] = frame.parts;
    // effectArgs is hex of p5,p6,p7,p8 — EVT_29 varies p7 per cell (0x1e,0x3c,...)
    const p7 = parseInt(record.actions[0].dirs[0].cells[frame.drawnCell].parts[0].effectArgs.slice(4, 6), 16);
    effectArg6.push([part.effectParams.arg7, p7]);
    assert.equal(part.x, 10, 'wide part dx 0 applied to the passed origin');
    assert.equal(part.y, 20 - 60, 'wide part dy s8(-60) applied');
  }
  assert.deepEqual(cells, [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7, 0, 1],
    'full-rate advance; overrun clamps to 0 and the loop continues (never freezes)');
  assert.equal(state.hold, 1, 'loader hold stays 1: end detection never runs (0x6d834)');
  assert.ok(effectArg6.every(([a, b]) => a === b),
    'arg7 is p7 verbatim of the drawn cell in every tick (0x7214c)');
  assert.equal(new Set(cells.map((c) => JSON.stringify(effectArg6[c]))).size, 8);
});

test('hold regimes: scripted hold=0 plays once and freezes at maxFrame; frozen never advances (0x6d84c-0x6d874)', () => {
  const record = parsedRecord('s/SPR_EVT_29');
  const { images } = manifestImages('s/SPR_EVT_29');
  const state = createMotionState(); // Objects_setMotion(..., hold=0) reset value
  const cells = [];
  for (let t = 0; t < 12; t += 1) {
    cells.push(stepSprite(record, state, images, { kind: 'object' }).drawnCell);
  }
  assert.deepEqual(cells, [0, 1, 2, 3, 4, 5, 6, 7, 7, 7, 7, 7],
    'kind-3 end: hold=0xFF + counter clamped to maxFrame (strb r0 @0x6d870)');
  assert.equal(state.hold, 0xff);
  assert.equal(state.cell, 7);
  const frozenCells = [];
  for (let t = 0; t < 4; t += 1) frozenCells.push(stepSprite(record, state, images, { kind: 'object' }).drawnCell);
  assert.deepEqual(frozenCells, [7, 7, 7, 7], 'frozen object keeps painting the last cell (0x6d81c skips advance)');
  // animate argument: Objects_drawObject returns before the advance when the
  // caller passes animate != 0 (0x6d7f8 cmp r8,#0); Map_drawMap always passes 0
  // (0x5f284/0x5f36c/0x5f550/0x5f694), so room animation is driver-controlled.
  const paused = createLoadedMotionState();
  stepSprite(record, paused, images, { kind: 'object', animate: false });
  assert.deepEqual(paused, { cell: 0, hold: 1, drawnCell: 0 });
});

test('kind-1 overlays advance once every 2nd frame (MainFrame parity 0x6d97c-0x6d9a8) and loop on overrun', () => {
  const record = parsedRecord('sao/SPR_AO_01');
  const { images } = manifestImages('sao/SPR_AO_01');
  assert.equal(getMaxFrame(record, 0, 0), 2);
  const parity = (counter) => (counter & 1) === 0; // gate: advance when bit0 clear
  const loop = (state) => {
    const seq = [];
    for (let frame = 0; frame < 12; frame += 1) {
      seq.push(stepSprite(record, state, images, { kind: 'cursor', gateOpen: parity(frame) }).drawnCell);
    }
    return seq;
  };
  const loaded = createLoadedMotionState();
  assert.deepEqual(loop(loaded), [0, 1, 1, 2, 2, 0, 0, 1, 1, 2, 2, 0],
    'half-rate motion; overrun cell clamps to 0 in the next draw (0x72024-0x72058) -> loops');
  assert.equal(loaded.hold, 1, 'loader hold: no end check ever (0x6d9c0)');
  const scripted = createMotionState();
  assert.deepEqual(loop(scripted), [0, 1, 1, 2, 2, 0, 0, 1, 1, 2, 2, 0],
    'even with end detection (hold=0) kind 1 sets hold WITHOUT clamping (0x6d9e8-0x6d9ec) and keeps cycling');
  assert.equal(scripted.hold, 0xff, 'the end byte is set at the first overrun (mvngt/strbgt)');
  // two parts per cell keep their stream order on every drawn cell
  const frame = drawSpriteCell(record, images, { cell: 2 });
  const c2 = record.actions[0].dirs[0].cells[2];
  assert.equal(frame.parts.length, c2.parts.length);
  assert.deepEqual(frame.parts.map((p) => [p.child, p.x, p.y]), c2.parts.map((p) => [p.child, p.x, p.y]),
    'composite order = part stream order (loop 0x72210-0x72304)');
});

/* ============================================== action gating / word-zero */

test('out-of-range action: skipped entirely, motion state untouched (0x6d7b4-0x6d7c0)', () => {
  const record = parsedRecord('sao/SPR_AO_01');
  const { images } = manifestImages('sao/SPR_AO_01');
  assert.equal(record.header.actionCount, 2);
  for (const action of [2, 99, 0x80]) { // s8(0x80) = -128 < 0 also skips (ldrsb)
    const state = createLoadedMotionState();
    const frame = stepSprite(record, state, images, { kind: 'object', action });
    assert.equal(frame.skipped, true, `action ${action} skipped`);
    assert.equal(frame.drawnCell, null);
    assert.deepEqual(frame.parts, []);
    assert.deepEqual(state, { cell: 0, hold: 1 }, 'no store, no advance: counter bytes stay as-is');
  }
  const inRange = stepSprite(record, createMotionState(), images, { action: 1, kind: 'object' });
  assert.equal(inRange.skipped, false, 'action 1 < actionCount draws (dirCounts [1,1])');
});

test('zeroed runtime word = blob offset 0: empty action/dirs draw the FIRST parsed cell (calloc blocks, 0x72050-0x720b0)', () => {
  // wire: G=2; action0: 1 dir, 1 cell, one narrow part (child 7, dx 3, dy -4);
  //       action1: dirCount 0 (empty).
  const wire = Uint8Array.from([0x01, 0x00, 0x02,
    0x01, 0x01, 0x01, 0x00, 0x07, 0x03, 0xfc,
    0x00]);
  const rec = parseSpriteRecord(wire, 'wordZero');
  assert.ok(rec.exactEof);
  assert.equal(rec.actions[1].empty, true);
  const images = [{ children: Array.from({ length: 8 }, (_, i) => ({ width: 2 + i, height: 3 + i })) }];

  const rt = resolveRuntimeTarget(rec, 1, 0, 0);
  assert.equal(rt.skipped, false);
  assert.equal(rt.wordZero, true);
  assert.equal(rt.target.index, 0);
  const frame = drawSpriteCell(rec, images, { action: 1, dir: 0, x: 5, y: 5 });
  assert.equal(frame.drawnCell, 0, 'maxFrame = s8(0-1) = -1 -> clamp to 0');
  assert.equal(frame.wordZero, true);
  assert.equal(frame.parts.length, 1, 'native draws the first parsed cell, not nothing');
  assert.deepEqual([frame.parts[0].x, frame.parts[0].y], [8, 1], 'origin + s8 dx/dy');
  assert.deepEqual([frame.parts[0].width, frame.parts[0].height], [9, 10], 'images[0]+7*16 child record');

  // dir beyond dirCount reads the same zeroed region
  assert.equal(resolveRuntimeTarget(rec, 0, 2, 0).wordZero, true);
  assert.equal(drawSpriteCell(rec, images, { action: 0, dir: 2 }).parts[0].child, 7);
  // dir < 0 returns before addressing (0x71ff4-0x72008): no quirk, no parts
  const neg = resolveRuntimeTarget(rec, 0, -1, 0);
  assert.equal(neg.target, null);
  assert.equal(neg.wordZero, false);
  assert.deepEqual(drawSpriteCell(rec, images, { dir: -1 }).parts, []);
  // the quirk does not redirect via the port firstFrame policy: drawnCell 0
  assert.equal(frame.parts[0].op, 'drawImage');

  // stepping an empty action keeps drawing the first cell forever: 1 -> clamp 0
  const state = createLoadedMotionState();
  const seq = [];
  for (let t = 0; t < 3; t += 1) {
    const f = stepSprite(rec, state, images, { kind: 'object', action: 1 });
    seq.push([f.drawnCell, f.parts.length]);
  }
  assert.deepEqual(seq, [[0, 1], [0, 1], [0, 1]],
    'counter overrun clamps to 0 and strbs back (0x6d7f4) while hold=1 advances (0x6d834)');
});

test('getMaxFrame is s8 like the native byte math; cellCount 0 dirs stay drawable-empty', () => {
  const wire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x00]); // 1 dir, 0 cells
  const rec = parseSpriteRecord(wire, 'zeroDir');
  assert.equal(getMaxFrame(rec, 0, 0), -1, 'ldrb 0, sub #1 -> s8 -1');
  const rt = resolveRuntimeTarget(rec, 0, 0, 0);
  assert.equal(rt.skipped, false);
  assert.equal(rt.wordZero, false, 'a record with NO parsed cells has nothing to redirect to');
  assert.deepEqual(drawSpriteCell(rec, [], {}).parts, []);
});

/* =================================================== part composite order */

test('real cell s/SPR_C_0 a7d0 emits stream-order commands: N0, [skip->nothing], W2(p8=0x10 plain), N0', () => {
  const record = parsedRecord('s/SPR_C_0');
  const { images } = manifestImages('s/SPR_C_0'); // i/IMG_C_0, 8 children
  const cell = record.actions[7].dirs[0].cells[0];
  assert.equal(cell.parts.length, 4, 'parsed stream keeps the 0x7F skip record');
  assert.equal(cell.parts[1].skip, true);
  const frame = drawSpriteCell(record, images, { action: 7, dir: 0, cell: 0, x: 50, y: 60 });
  assert.equal(frame.parts.length, 3, 'skip consumes 4 bytes and emits nothing (0x7221c-0x72224)');
  assert.deepEqual(frame.parts.map((p) => p.op), ['drawImage', 'drawEffect', 'drawImage'],
    'composite follows the part stream order');
  assert.deepEqual(frame.parts.map((p) => p.child), [2, 5, 1]);
  assert.deepEqual(frame.parts.map((p) => p.childByteOffset), [2, 5, 1].map((c) => c * IMAGE_CHILD_STRIDE),
    'images[b0&0x1F] + child*16 addressing (0x72294 lsl r3,child,#4)');
  assert.deepEqual(frame.parts.map((p) => [p.x, p.y]), [[50, 60], [50, 60], [54, 60]]);
  assert.deepEqual(frame.parts.map((p) => p.mode), [0x10, 0x10, 0x10],
    'drawImage carries the DM_DrawImage flip slot 0x10 (the old 0x12 was the ANCHOR arg, now base.anchor = PART_ANCHOR)');
  assert.deepEqual(frame.parts.map((p) => p.mirror), [false, false, false],
    'hex 80050000191b00ff10: p8=0x10 -> selector 0 -> plain effect mode 0x10 (0x72148)');
  assert.deepEqual(frame.parts[1].effectParams, { arg4: 0x19 << 2, arg5: 0x1b << 2, arg6: 0, arg7: 0xff, p8: 0x10 });
  const c0 = manifest.records.find((r) => r.name === 'i/IMG_C_0');
  const dims = c0.imageIds.map((id) => {
    const im = manifest.images.find((i) => i.id === id);
    return [im.width, im.height];
  });
  assert.deepEqual(frame.parts.map((p) => [p.width, p.height]), [2, 5, 1].map((c) => dims[c]),
    'child record w/h come from the manifest numbers only (16-byte Gbm record)');
  // dir 2/3 start with the skip record: still 3 commands, same children
  for (const d of [2, 3]) {
    const f = drawSpriteCell(record, images, { action: 7, dir: d, x: 0, y: 0 });
    assert.deepEqual(f.parts.map((p) => p.child), [2, 5, 1], `dir ${d} skip-first cell`);
    assert.deepEqual(f.parts.map((p) => p.op), ['drawImage', 'drawEffect', 'drawImage']);
  }
});

test('mirrored parts: narrow type 1 -> DM_DrawImageMirror mode 8, type 2 -> mode 4 (0x72274-0x72284, bl 0x722f0)', () => {
  const record = parsedRecord('s/SPR_CH_00'); // i/IMG_CH_00 (15 children)
  const { images } = manifestImages('s/SPR_CH_00');
  const frame = drawSpriteCell(record, images, { action: 12, dir: 0, cell: 0, x: 100, y: 100 });
  assert.equal(frame.parts.length, 4);
  assert.ok(frame.parts.every((p) => p.op === 'drawImageMirror' && p.mode === 8 && p.mirror === true),
    's/SPR_CH_00 a12c0: four b0=0x20 narrow parts, type (b0>>5)&3 = 1 -> mode 8');
  assert.deepEqual(frame.parts.map((p) => p.child), [1, 0, 6, 13]);
  assert.deepEqual(frame.parts.map((p) => [p.x, p.y]), [[29, 147], [40, 57], [50, 65], [45, 81]],
    's8 part offsets (x: -71,-60,-50,-55; y: 47,-43,-35,-19) on the draw origin');
  const cctr = parsedRecord('s/SPR_CCTR');
  const wideParts = cctr.actions[0].dirs[0].cells[0].parts;
  const wide = drawSpriteCell(cctr, [{ children: Array.from({ length: 2 }, () => ({ width: 4, height: 4 })) }], { cell: 0 });
  assert.equal(wide.parts.length, wideParts.length);
  assert.deepEqual(wide.parts.map((p) => p.mode), wideParts.map((w) => EFFECT_MODE[w.p8 & 3]),
    'effect mode from the FINAL byte p8&3: {0:0x10 plain, 1:8, 2/3:4} (0x72124-0x72170)');
  assert.deepEqual(wide.parts.map((p) => p.mirror), wideParts.map((w) => (w.p8 & 3) !== 0));
  assert.ok(wide.parts.some((p) => p.mode === 4 && p.mirror === true), 'tails 0x12 -> selector 2 -> mode 4 flip');
});

/* ==================================================== real room scene plan */

function room2Plan() {
  const room = maps.maps.find((r) => r.id === 2);
  assert.ok(room, 'maps.json keeps room id 2');
  const overlays = [
    ...(room.objects.default || []),
    ...(room.objects.top || []),
    ...(room.objects.bottom || []),
  ];
  const ordered = nativeRoomDrawOrder({ sprites: room.sprites, doors: room.doors, overlays });
  return { room, overlays, ordered };
}

test('real room 2 draw plan order: doors+sprites (def list, s16-y asc) strictly before overlays (top list)', () => {
  const { room, ordered } = room2Plan();
  // Independent oracle computed from the wire data with the cited rule:
  const y16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);
  const objects = [...room.sprites, ...room.doors].sort((a, b) => y16(a.y) - y16(b.y)
    || (room.sprites.includes(a) ? 0 : 1) - (room.sprites.includes(b) ? 0 : 1)
    || room.sprites.indexOf(a) - room.sprites.indexOf(b));
  // (sprites were inserted before doors: 0x6e1f0 loop over [hdr+7] then 0x6e244
  //  loop over [hdr+6]; equal keys keep insertion order per 0x5b1ec-0x5b204.)
  const overlayWire = [...room.objects.default, ...room.objects.top, ...room.objects.bottom]
    .sort((a, b) => y16(a.y) - y16(b.y));
  const expectKinds = [
    ...objects.map((e) => (room.doors.includes(e) ? 2 : 3)),
    ...overlayWire.map(() => 1),
  ];
  assert.deepEqual(ordered.map((p) => p.kind), expectKinds,
    'Objects_drawObject kind per entry (2 = door: emitted, NEVER drawn, 0x6d6e0-0x6d6ec)');
  const firstOverlay = ordered.findIndex((p) => p.layer === 'overlays');
  assert.equal(firstOverlay, objects.length, 'def list walk (0x5f1f0) completes before top list walk (0x5f4b8)');
  assert.deepEqual(ordered.slice(0, firstOverlay).map((p) => y16(p.entry.y)),
    [61, 67, 80, 104, 115, 141, 158, 159, 160, 176], 's16-y ascending across the merged list');
  assert.deepEqual(ordered.slice(firstOverlay).map((p) => p.entry.resourceIndex),
    [45, 45, 45, 1, 1, 44], 'overlays y-sorted: (206,75) (41,76) (125,94) (160,128) (98,147) (122,219)');
});

test('full room 2 plan: which PART is emitted before which, end to end (strict bindings)', () => {
  const { room, ordered } = room2Plan();
  const actual = [];
  for (const plan of ordered) {
    assert.ok([1, 2, 3].includes(plan.kind), 'native kinds: 3 sprite, 2 door, 1 overlay');
    if (plan.kind === ROOM_DRAW_SEQUENCE.doorKind) continue; // kind 2 draws nothing (0x6d6e0-0x6d6ec)
    const defName = plan.kind === 3
      ? `sno/SPR_NO_${String(plan.entry.resourceId).padStart(2, '0')}`
      : overlayNamesForPlacement(plan.entry.resourceIndex, room.imageResources).definition;
    const { images } = manifestImages(defName);
    const frame = drawSpriteCell(parsedRecord(defName), images, {
      x: plan.entry.x, y: plan.entry.y, bindings: 'strict',
    });
    if (frame.parts.length === 0) actual.push([defName, 'NONE']);
    for (const part of frame.parts) {
      actual.push([defName, `${part.op === 'drawEffect' ? 'W' : 'N'}:${part.child}`,
        part.x, part.y, plan.entry.y]);
    }
  }
  assert.deepEqual(actual.map((a) => a.slice(0, 2)), [
    ['sno/SPR_NO_14', 'NONE'], ['sno/SPR_NO_13', 'N:0'], ['sno/SPR_NO_15', 'N:0'],
    ['sno/SPR_NO_12', 'NONE'], ['sno/SPR_NO_16', 'N:0'], ['sno/SPR_NO_17', 'N:0'],
    ['sno/SPR_NO_11', 'N:0'],
    ['sao/SPR_AO_44', 'W:0'], ['sao/SPR_AO_44', 'W:0'], ['sao/SPR_AO_44', 'W:0'],
    ['sao/SPR_AO_00', 'W:4'], ['sao/SPR_AO_00', 'W:4'], ['sao/SPR_AO_43', 'W:0'],
  ],
  'room emits in native list order: NO_14(blank) NO_13 NO_15 NO_12(blank) NO_16 NO_17 NO_11, then AO_44 x3, AO_00 x2, AO_43');
  // part positions carry the placement through to the composite (no camera here)
  const spriteEntries = actual.filter((a) => a.length === 5);
  assert.deepEqual(spriteEntries[0].slice(2, 4), [175, 115 - 14], 'NO_13 first part = placement (175,115) + s8(0,-14)');
});

/* ===================================================== camera / scroll pos */

test('camera/scroll origin: part abs pos = world + s8(mapState) + (show - camera) + s8(part dx/dy)', () => {
  const view = rop2MapView(300, 400, { camX: 12, camY: 40 });
  // native fields: showX=ms+8 (0x5cfec), camX=ms+0x14 (0x5d0c4)
  const at = roomObjectDrawOrigin(120, 176, view);
  assert.deepEqual(at, { x: 120 + (0 - 12), y: 176 + (50 - 40) },
    '0x5f190-0x5f198 rsb showX-camX / showY-camY, added at 0x5f338-0x5f354');
  assert.deepEqual(at, rop2WorldToScreen(120, 176, view), 'one shared world->screen transform');
  const withDrift = roomObjectDrawOrigin(120, 176, view, { x: -3, y: 5 });
  assert.deepEqual(withDrift, { x: 105, y: 191 }, 'mapState+0x22/0x23 s8 fine offsets (ldrsb @0x5f338/0x5f33c)');
  const record = parsedRecord('sno/SPR_NO_11');
  const { images } = manifestImages('sno/SPR_NO_11');
  const frame = drawSpriteCell(record, images, { x: at.x, y: at.y, bindings: 'strict' });
  assert.deepEqual([frame.parts[0].x, frame.parts[0].y], [at.x, at.y - 3],
    'the sprite cell draws at origin + s8 part offset (0x722b8/0x722c8 asr #24)');
  // scrolled fully left of the camera: s16 signed position survives
  const off = rop2MapView(300, 400, { camX: 60, camY: 100 });
  const atOff = roomObjectDrawOrigin(10, 5, off);
  assert.deepEqual(atOff, { x: 10 - 60, y: 5 + (50 - 100) });
});

/* ======================================================= fail-closed gates */

test('fail-closed: strict bindings THROW on malformed sprite bindings (never a silent no-draw)', () => {
  const record = parsedRecord('sno/SPR_NO_11');
  assert.throws(() => drawSpriteCell(record, [], { bindings: 'strict' }),
    /does not resolve/);
  assert.throws(() => drawSpriteCell(record, [{ children: [] }], { bindings: 'strict' }),
    /child 0/);
  const state = createLoadedMotionState();
  assert.throws(() => stepSprite(record, state, [{ children: [] }], { bindings: 'strict' }),
    /rop2 sprite/);
  assert.deepEqual(state, { cell: 0, hold: 1 }, 'the throw precedes any state mutation');
  // lenient (host-compatible default) still emits an unresolved command
  const lenient = drawSpriteCell(record, [{ children: [] }], { bindings: 'lenient' });
  assert.equal(lenient.parts.length, 1);
  assert.equal(lenient.parts[0].width, null);
  assert.equal(lenient.parts[0].left, null, 'unresolved box -> no blit coordinate (fail closed downstream)');
  assert.equal(lenient.parts[0].top, null);
  // skip records need no binding: an all-skip cell must NOT throw
  const skipWire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x01, 0x01, 0x7f, 0x00, 0x00, 0x00]);
  const skipRec = parseSpriteRecord(skipWire, 'allSkip');
  assert.ok(skipRec.exactEof);
  const sf = drawSpriteCell(skipRec, [], { bindings: 'strict' });
  assert.deepEqual(sf.parts, [], '0x7F emits nothing natively too (0x72224)');
});

test('port regressions stay cited: ROOM_DRAW_FLAGS passes no extent bits; clamped draws return their cell', () => {
  assert.equal(ROOM_DRAW_FLAGS, 0x12, 'Objects_drawObject mov ip,#0x12 (0x6d7dc/0x6d958)');
  const record = parsedRecord('s/SPR_EVT_29');
  assert.deepEqual(resolveDrawnCell(record, 0, 0, 200), { maxFrame: 7, drawnCell: 0, valid: false });
  assert.equal(resolveRuntimeTarget(record, 0, 0, 200).drawnCell, 0);
  const state = { cell: 200, hold: 1 };
  stepSprite(record, state, [], { kind: 'object' });
  assert.equal(state.cell, 1, 'clamped draw returns 0 (0x72058), strb back (0x6d7f4), +1 advance');
  const sorted = sortByNativeDrawOrder([{ y: 0x8001 }, { y: 3 }, { y: 0x8000 }]);
  assert.deepEqual(sorted.map((e) => e.y), [0x8000, 0x8001, 3], 'sort key is SIGNED s16 y (0x5b194 ldrsh)');
});

/* ============================================ per-part anchor 0x12 rule */

test('PART ANCHOR 0x12 (RoP2): NARROW parts centre on their OWN point — cross-module vs anchors.js (0x7228c/0x72290 -> GM_CalcAnchor; wide parts follow the per-case rule in the sweep below)', () => {
  // DM_DrawImage carries its hardcoded FLIP slot (0x10), never the anchor —
  // the mislabelled NARROW_OPS[0].mode 0x12 was the a9 anchor argument.
  assert.equal(NARROW_OPS[0].mode, EFFECT_MODE[0], 'drawImage carries the flip 0x10, not an anchor');
  assert.equal(PART_ANCHOR, 0x12);
  assert.equal(ANCHOR_CENTER, PART_ANCHOR);
  assert.equal(ROOM_DRAW_FLAGS, 0x12, 'different 0x12, different slot: the SP flags word stays');

  // Multi-size mirror cell: s/SPR_CH_00 a12d0 = four narrow type-1 parts on
  // children of DIFFERENT sizes (x/y stay the anchor points, 100-part pins
  // above). Every emitted box must satisfy the per-part rule, and the
  // shifts must NOT be one uniform translation.
  const record = parsedRecord('s/SPR_CH_00');
  const { images } = manifestImages('s/SPR_CH_00');
  const frame = drawSpriteCell(record, images, { action: 12, dir: 0, cell: 0, x: 100, y: 100 });
  assert.equal(frame.parts.length, 4);
  const shifts = new Set();
  for (const part of frame.parts) {
    assert.equal(part.anchor, 0x12);
    assert.ok(Number.isInteger(part.left) && Number.isInteger(part.top));
    assert.deepEqual([part.left, part.top],
      applyAnchor(part.x, part.y, part.width, part.height, 0x12),
      `child ${part.child} ${part.width}x${part.height}`);
    shifts.add(`${part.left - part.x},${part.top - part.y}`);
  }
  assert.ok(shifts.size > 1, 'parts of one cell shift by DIFFERENT amounts (per-part w>>1/h>>1)');
});

test('corpus sweep (RoP2): every drawable part of all 351 defs satisfies the native placement rule (uniformly centred on footprint)', () => {
  // libroomofprey2.arm32 verification:
  // SP_drawSprite @0x71fc4 pushes anchor 0x12 @0x72184/@0x72194 -> DM_DrawEffect
  // @0x3662c -> GM_DrawEffectClip @0x4bcc0 -> leaves GM_DrawImageMirrorClip565 @0x51a9c
  // (plain) and GM_DrawImageBlendingClip565 @0x4ff78 (blend) receive HARD-CODED anchor
  // 0x12 (@0x4b0bc/@0x4b368) -> GM_CalcAnchor @0x4ad64 centres on w>>1 and h>>1.
  // Rotated leaves (0x4f590/0x4da54) and Stretch leaves (0x4d578/0x4d08c/0x4c2bc)
  // also invoke GM_CalcAnchor. Uniform rule: all wide parts centre on footprint.
  let checked = 0; let scaled = 0; let wide = 0; let transposed = 0; let gray = 0;
  for (const def of parsed.sprites) {
    let images;
    try {
      images = manifestImages(def.name).images;
    } catch {
      continue; // defs without a paired container in the manifest
    }
    const record = parsedRecord(def.name);
    for (const act of record.actions) {
      if (act.empty) continue;
      for (let dir = 0; dir < act.dirCount; dir += 1) {
        for (let cell = 0; cell < act.dirs[dir].cells.length; cell += 1) {
          const frame = drawSpriteCell(record, images, {
            action: act.index, dir, cell, x: 3, y: 5, firstFrame: false,
          });
          for (const part of frame.parts) {
            if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) {
              assert.equal(part.anchorWidth, null, `${def.name}: left null only with an unresolved box`);
              continue;
            }
            assert.equal(part.anchor, 0x12);
            const where = `${def.name} a${act.index}d${dir}c${cell}`;
            if (part.op === 'drawEffect') {
              const p = part.effectParams;
              const isScaled = p.arg4 !== 100 || p.arg5 !== 100;
              const isGray = part.scale === 16;
              assert.equal(part.transposed, p.arg6 === 90 || p.arg6 === 270, `${where}: transpose iff 90/270`);
              assert.deepEqual([part.boxW, part.boxH],
                part.transposed ? [part.anchorHeight, part.anchorWidth] : [part.anchorWidth, part.anchorHeight],
                `${where}: footprint is the (transposed) scaled box`);
              assert.equal(part.alpha255, p.arg7, `${where}: alpha is the p7 byte, never pinned`);
              assert.deepEqual([part.left, part.top],
                applyAnchor(part.x, part.y, part.boxW, part.boxH, 0x12),
                `${where}: wide parts are CENTRED on the footprint (libroomofprey2.arm32 leaf anchor 0x12 -> GM_CalcAnchor @0x4ad64)`);
              if (isScaled) scaled += 1;
              if (isGray) gray += 1;
              if (part.transposed) transposed += 1;
              wide += 1;
            } else {
              assert.deepEqual([part.left, part.top],
                applyAnchor(part.x, part.y, part.anchorWidth, part.anchorHeight, 0x12), where);
              assert.equal(part.anchorWidth, part.width, `${where}: narrow box == source`);
              assert.equal(part.anchorHeight, part.height, `${where}: narrow box == source`);
            }
            checked += 1;
          }
        }
      }
    }
  }
  assert.ok(checked > 25000, `corpus parts checked: ${checked}`);
  assert.ok(wide > 0, `wide parts swept: ${wide}`);
  assert.ok(scaled > 0, `scaled/gray wide parts swept: ${scaled}`);
  assert.ok(transposed > 0, `transposed (90/270) wide parts swept: ${transposed}`);
  assert.ok(gray > 0, `gray (blend-16) wide parts swept: ${gray}`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-sprite-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-sprite-render", async () => {
/** GAME-PACK 2 (RoP2) sprite renderer model tests — parser reproduction of
 * `.analysis/rop2/spec-sprites/sprites-parsed.json`, frame/motion semantics
 * (SP_drawSprite @0x71fc4, Objects_drawObject @0x6d6b4) and the documented
 * quirks (cell-word spill, last-cell-wins colX, 9B-wide / 0x7F-skip parts).
 *
 * The original record .bin payloads are not in the worktree, so wire bytes
 * are re-synthesized from the byte-verified part dumps in parsed-raw.json
 * (every part carries its exact `hex`); synthesis is proven identical to the
 * shipped corpus by matching each record's `sha256`/`byteLength` BEFORE the
 * JS parser is run over it.
 */


const specDir = fileURLToPath(new URL('../.analysis/rop2/spec-sprites/', __TESTS_URL));
const parsed = JSON.parse(fs.readFileSync(specDir + 'sprites-parsed.json', 'utf8'));
const rawDump = JSON.parse(fs.readFileSync(specDir + 'parsed-raw.json', 'utf8'));
const manifest = JSON.parse(fs.readFileSync(
  fileURLToPath(new URL('../.analysis/rop2/assets/manifest.json', __TESTS_URL)), 'utf8'));
const audit = JSON.parse(fs.readFileSync(
  fileURLToPath(new URL('../.analysis/rop2/assets/sprites.json', __TESTS_URL)), 'utf8'));

const byName = new Map(parsed.sprites.map((s) => [s.name, s]));
const byte = (v) => (v < 0 ? v + 256 : v);

/** Rebuild one definition's exact wire bytes from the byte-verified part dump. */
function synthesizeRecordBytes(def) {
  const raw = rawDump[def.name];
  assert.ok(raw, `parsed-raw.json has ${def.name}`);
  const out = [];
  out.push(def.header.flagsByte, ...def.header.table, def.header.actionCount);
  for (let g = 0; g < def.actions.length; g += 1) {
    const act = def.actions[g];
    out.push(byte(act.dirCount));
    if (act.empty) continue;
    const rawDirs = raw.actions[g];
    assert.equal(rawDirs.length, act.dirCount, `${def.name} action ${g} dir count`);
    for (let j = 0; j < act.dirs.length; j += 1) {
      const dir = act.dirs[j];
      out.push(dir.cellCount);
      const rawCells = rawDirs[j];
      assert.equal(rawCells.length, dir.cellCount, `${def.name} a${g}d${j} cell count`);
      for (let k = 0; k < dir.cells.length; k += 1) {
        const cell = dir.cells[k];
        out.push(byte(rawCells[k].F));
        assert.equal(rawCells[k].i, k);
        assert.equal(rawCells[k].parts.length, cell.parts.length, `${def.name} a${g}d${j}c${k}`);
        for (const part of rawCells[k].parts) {
          assert.match(part.hex, /^([0-9a-f]{2})+$/);
          for (let q = 0; q < part.hex.length / 2; q += 1) {
            out.push(parseInt(part.hex.slice(q * 2, q * 2 + 2), 16));
          }
        }
        if (def.header.hasCollision) {
          assert.ok(cell.box, `${def.name} a${g}d${j}c${k} missing box`);
          out.push(byte(cell.box.colX));
          if (cell.box.colX !== -1) out.push(byte(cell.box.colY), byte(cell.box.colW), byte(cell.box.colH));
        } else {
          assert.equal(cell.box, null);
        }
      }
    }
  }
  return Uint8Array.from(out);
}

/** Project a parsed part down to the fields sprites-parsed.json records. */
function projectPart(part) {
  if (part.skip) return { skip: true };
  const out = { type: part.type, child: part.child, x: part.x, y: part.y };
  if (part.wide) {
    out.wide = true;
    out.param = part.param;
    out.effectArgs = part.effectArgs;
  }
  return out;
}

function projectCell(cell) {
  return {
    index: cell.index,
    wordIndex: cell.wordIndex,
    blobOffset: cell.blobOffset,
    partCount: cell.partCount,
    parts: cell.parts.map(projectPart),
    box: cell.box,
  };
}

test('corpus fixtures are staged byte-verified (351 definitions, exact EOF)', () => {
  assert.equal(parsed.format, 'roomofprey2-sprites-parsed-v1');
  assert.equal(parsed.summary.definitions, 351);
  assert.equal(parsed.summary.parsedExact, 351);
  assert.deepEqual(parsed.summary.byFamily, { s: 58, sao: 51, sno: 242 });
  assert.equal(parsed.summary.collisionDefinitions, 242);
});

test('parser reproduces sprites-parsed.json for all 351 definitions (byte-exact wire + deep-equal)', () => {
  let reproduced = 0;
  for (const def of parsed.sprites) {
    const bytes = synthesizeRecordBytes(def);
    // synthesis is provably the shipped record: exact length and sha256
    assert.equal(bytes.length, def.byteLength, `${def.name} byte length`);
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), def.sha256, `${def.name} sha256`);
    assert.equal(def.status, 'parsed-exact-eof');

    const record = parseSpriteRecord(bytes, def.name);
    assert.ok(record.exactEof, `${def.name}: parser must consume to exact EOF`);
    assert.equal(record.consumed, def.byteLength);
    assert.deepEqual(record.header, def.header, `${def.name} header`);
    assert.equal(record.actions.length, def.actionCount, `${def.name} action count`);

    const cells = [];
    for (const act of record.actions) for (const dr of act.dirs) cells.push(...dr.cells.map(projectCell));
    const wantCells = [];
    for (const act of def.actions) for (const dr of act.dirs) wantCells.push(...dr.cells.map(projectCell));
    assert.deepEqual(record.actions.map((a) => ({ index: a.index, dirCount: a.dirCount, empty: a.empty })),
      def.actions.map((a) => ({ index: a.index, dirCount: a.dirCount, empty: a.empty })), `${def.name} action shapes`);
    for (let a = 0; a < def.actions.length; a += 1) {
      assert.deepEqual(record.actions[a].dirs.map((d) => ({ index: d.index, cellCount: d.cellCount })),
        def.actions[a].dirs.map((d) => ({ index: d.index, cellCount: d.cellCount })), `${def.name} action ${a} dirs`);
    }
    assert.deepEqual(cells, wantCells, `${def.name} cells/parts/boxes`);
    const cellTotal = cells.length;
    assert.equal(cellTotal, def.cellTotal, `${def.name} cellTotal`);
    assert.equal(cells.reduce((n, c) => n + c.parts.length, 0), def.partTotal, `${def.name} partTotal`);
    assert.equal(record.partStreamOrigin, rawDump[def.name].partStreamOrigin, `${def.name} part-stream origin`);
    reproduced += 1;
  }
  assert.equal(reproduced, 351, 'JS parser reproduces every definition');
});

test('part grammar census matches the spec (narrow/wide/skip totals, slot byte always 0)', () => {
  let narrow = 0;
  let wide = 0;
  let skip = 0;
  const slots = new Set();
  for (const def of parsed.sprites) {
    for (const act of def.actions) for (const dr of act.dirs) for (const cell of dr.cells) {
      for (const part of cell.parts) {
        if (part.skip) skip += 1;
        else if (part.wide) wide += 1;
        else narrow += 1;
      }
    }
  }
  for (const def of parsed.sprites) {
    const record = parseSpriteRecord(synthesizeRecordBytes(def), def.name);
    for (const act of record.actions) for (const dr of act.dirs) for (const cell of dr.cells) {
      for (const part of cell.parts) if (!part.skip) slots.add(part.image);
    }
  }
  assert.deepEqual([narrow, wide, skip], [18702, 8684, 283], 'spec §6 part census');
  assert.deepEqual([...slots], [0], 'image slot byte b0&0x1F is always 0 (single image block)');
});

test('motion model: getMaxFrame, draw-time clamp to cell 0, object freeze at last cell', () => {
  const record = parseSpriteRecord(synthesizeRecordBytes(byName.get('s/SPR_EVT_00')), 's/SPR_EVT_00');
  assert.equal(getMaxFrame(record, 2, 0), 75, 'cellCount 76 -> last cell 75 (SP_getMaxFrame @0x719b4)');
  assert.equal(getMaxFrame(record, 99, 0), -1, 'invalid action');
  assert.equal(getMaxFrame(record, 0, 1), -1, 'dir beyond dirCount');
  assert.equal(resolveDrawnCell(record, 2, 0, 200).drawnCell, 0, 'overrun cell draws 0 (0x72024-0x72058)');
  assert.equal(resolveDrawnCell(record, 2, 0, -1).drawnCell, 0, 'negative cell draws 0');

  // synthetic 3-cell anim exercises the Objects_drawObject kind-3 path
  const wire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x03,
    0x01, 0x00, 0x00, 0x01, 0x01, // cell0 part
    0x01, 0x00, 0x00, 0x01, 0x01, // cell1 part
    0x01, 0x00, 0x00, 0x01, 0x01]); // cell2 part
  const anim = parseSpriteRecord(wire, 'synth3');
  assert.equal(getMaxFrame(anim, 0, 0), 2);
  const state = createMotionState();
  const drawn = [];
  for (let t = 0; t < 8; t += 1) drawn.push(stepSprite(anim, state, [[{ width: 1, height: 1 }]], {}).drawnCell);
  assert.deepEqual(drawn, [0, 1, 2, 2, 2, 2, 2, 2], 'advance then clamp+hold-freeze at maxFrame (0x6d810-0x6d874)');
  assert.equal(state.hold, 0xff, 'hold byte set once the end is reached');
  assert.equal(state.cell, 2, 'object path clamps the counter to maxFrame');

  // animate=false freezes the walk (r8 parameter path, 0x6d7f8)
  const paused = createMotionState();
  advanceMotion(paused, anim, 0, 0, 0, { kind: 'object', animate: false });
  assert.deepEqual(paused, { cell: 0, hold: 0, drawnCell: 0 });
});

test('motion model: cursor path advances every other tick and loops on overrun (0x6d97c-0x6d9f0)', () => {
  const wire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x02,
    0x01, 0x00, 0x00, 0x01, 0x01, // cell0
    0x01, 0x00, 0x00, 0x01, 0x01]); // cell1
  const anim = parseSpriteRecord(wire, 'cursor2');
  const state = createMotionState();
  const drawn = [];
  // MainFrame flags bit0 set -> advance skipped (every-other-tick motion)
  drawn.push(stepSprite(anim, state, null, { kind: 'cursor', gateOpen: false }).drawnCell);
  drawn.push(stepSprite(anim, state, null, { kind: 'cursor', gateOpen: false }).drawnCell);
  assert.deepEqual(drawn, [0, 0], 'gate closed holds the frame');
  // open gate alternately: 0 -> 1 -> (overrun 2 clamps to 0) -> loops
  const seq = [];
  for (let t = 0; t < 6; t += 1) {
    seq.push(stepSprite(anim, state, null, { kind: 'cursor', gateOpen: t % 2 === 0 }).drawnCell);
  }
  assert.equal(state.hold, 0xff, 'hold byte set at the first overrun (no counter rewrite - quirk)');
  assert.ok(seq.slice(-4).every((v) => v === 0 || v === 1), 'cursor keeps cycling cells, never freezes');
});

test('quirk: cell word spill for cell >= 50 (wordIndex 50*dir+cell)', () => {
  let spill = 0;
  let maxCell = 0;
  for (const def of parsed.sprites) {
    for (const act of def.actions) {
      for (const dr of act.dirs) {
        for (const cell of dr.cells) {
          assert.equal(cell.wordIndex, cellWordIndex(dr.index, cell.index));
          if (cell.index >= 50) {
            spill += 1;
            // spill is harmless only while the NEXT dir is unused (native quirk)
            assert.ok(dr.index + 1 >= act.dirCount || act.dirs[dr.index + 1].cellCount === 0,
              `${def.name}: spill cell ${cell.index} of dir ${dr.index} with a live next dir`);
          }
          maxCell = Math.max(maxCell, cell.index + 1);
        }
      }
    }
  }
  assert.equal(spill, 117, 'spec §0: 117 spill cells in the corpus');
  assert.equal(maxCell, 76, 'max cellCount 76');
});

test('quirk: collision runtime arrays - last-cell-wins colX, first-cell-wins colY/W/H', () => withStrictOriginalRoP2(() => {
  // wire: flags 0x81 (collision, table 1), G=2;
  // action0: 1 dir, 2 cells with DIFFERENT boxes; action1: 1 dir, 1 cell colX=-1.
  const part = [0x00, 0x00, 0x00, 0x00]; // narrow child0 (0x00,0x20,0x40 share layout)
  const wire = Uint8Array.from([
    0x81, 0x00, 0x02,        // hasCollision, table[0], G=2
    0x01, 0x02,              // action0: 1 dir, 2 cells
    0x01, ...part,           // cell0
    5, 6, 7, 8,              // box colX=5 != -1 -> refreshes X,Y,W,H
    0x01, ...part,           // cell1
    9, 10, 11, 12,           // box colX=9: refreshes colX only (k>0 never refreshes YWH)
    0x01, 0x01,              // action1: 1 dir, 1 cell
    0x01, ...part,           // its cell
    0xff,                    // box colX=-1 -> "no box" single byte
  ]);
  const record = parseSpriteRecord(wire, 'synthCol');
  assert.ok(record.exactEof);
  assert.deepEqual(record.actions[0].dirs[0].cells[0].box, { colX: 5, colY: 6, colW: 7, colH: 8 });
  assert.deepEqual(record.actions[0].dirs[0].cells[1].box, { colX: 9, colY: 10, colW: 11, colH: 12 });
  assert.deepEqual(record.collision[0], { colX: 9, colY: 6, colW: 7, colH: 8 },
    'colX last-cell-wins; colY/W/H refresh only at k==0 with colX != -1');
  assert.deepEqual(record.collision[1], { colX: -1, colY: 0, colW: 0, colH: 0 });
  assert.equal(simulateRuntimeCollision(record)[0].colX, 9);

  // cross-check the rule against real corpus records: recompute from the wire boxes
  let checked = 0;
  for (const def of parsed.sprites) {
    if (!def.header.hasCollision) continue;
    const rec = parseSpriteRecord(synthesizeRecordBytes(def), def.name);
    for (const act of def.actions) {
      assert.deepEqual(rec.collision[act.index], recordCollision(def, act.index),
        `${def.name} action ${act.index} runtime collision arrays`);
      checked += 1;
    }
  }
  assert.ok(checked > 500, `exercised the rule on ${checked} real actions`);
}));

/** Independent runtime-array recomputation from the JSON (test-side oracle). */
function recordCollision(def, actionIndex) {
  const act = def.actions[actionIndex];
  let colX = 0;
  let colY = 0;
  let colW = 0;
  let colH = 0;
  for (const dr of act.dirs) for (const cell of dr.cells) {
    colX = cell.box.colX;
    if (cell.index === 0 && cell.box.colX !== -1) {
      colY = cell.box.colY;
      colW = cell.box.colW;
      colH = cell.box.colH;
    }
  }
  return { colX, colY, colW, colH };
}

test('part encodings: 9B wide effect (mode from final byte, spec-deviation cited), 0x7F skip, narrow types', () => {
  const cctr = parseSpriteRecord(synthesizeRecordBytes(byName.get('s/SPR_CCTR')), 's/SPR_CCTR');
  const first = cctr.actions[0].dirs[0].cells[0].parts[0];
  assert.equal(first.wide, true);
  assert.equal(first.child, 0);
  assert.deepEqual({ x: first.x, y: first.y }, { x: -82, y: -107 });
  // raw hex c0 00 ae 95 1b 1b 5a ff 12: param 27, effectArgs 1b5aff12, tail 0x12
  assert.equal(first.param, 27);
  assert.equal(first.effectArgs, '1b5aff12');
  assert.equal(first.mode, EFFECT_MODE[0x12 & 3], 'wide mode = final byte & 3 (SP_drawSprite 0x72124 ldrb [r4,lr])');
  assert.equal(first.mode, 4);
  assert.equal(first.scale, 0x12 >> 2);
  assert.equal(first.type, 2);
  assert.deepEqual([first.p5, first.p6, first.p7, first.p8], [0x1b, 0x5a, 0xff, 0x12]);

  const c0 = parseSpriteRecord(synthesizeRecordBytes(byName.get('s/SPR_C_0')), 's/SPR_C_0');
  let sawSkip = false;
  let sawWide = false;
  for (const act of c0.actions) for (const dr of act.dirs) for (const cell of dr.cells) {
    for (const part of cell.parts) {
      if (part.skip) { sawSkip = true; assert.equal(part.child, undefined); }
      if (part.wide) sawWide = true;
    }
  }
  assert.ok(sawSkip, 's/SPR_C_0 contains 0x7F skip records');
  assert.ok(sawWide);

  // narrow type mapping: b0 0x00/0x20/0x40 -> type 0/1/2
  const narrowWire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x01,
    0x03,
    0x00, 0x0a, 0x02, 0xfd,
    0x20, 0x01, 0x05, 0x06,
    0x40, 0x02, 0x08, 0xf9]);
  const narrow = parseSpriteRecord(narrowWire, 'narrow3');
  assert.ok(narrow.exactEof);
  const parts = narrow.actions[0].dirs[0].cells[0].parts;
  assert.deepEqual(parts.map((p) => p.type), [0, 1, 2]);
  assert.deepEqual(parts.map((p) => [p.x, p.y]), [[2, -3], [5, 6], [8, -7]]);
});

test('draw commands: cell parts resolve to the paired container child (images[slot]+child*16)', () => {
  const corpus = loadRoP2ParsedSprites(parsed, manifest);
  assert.equal(corpus.definitionCount, 351);
  assert.equal(corpus.parsedExact, 351);
  const def = byName.get('sno/SPR_NO_00');
  assert.equal(corpus.pairedImageOf('sno/SPR_NO_00'), 'ino/IMG_NO_00');
  assert.equal(corpus.containerChildCount('ino/IMG_NO_00'), 1);

  const record = parseSpriteRecord(synthesizeRecordBytes(def), def.name);
  const children = [{ pixels: 'a', width: 32, height: 8 }];
  const frame = drawSpriteCell(record, [{ children }], { action: 0, dir: 0, cell: 0, x: 100, y: 50 });
  assert.equal(frame.drawnCell, 0);
  assert.deepEqual(frame.box, { colX: -17, colY: -8, colW: 34, colH: 13 }, 'per-cell wire box travels with the frame');
  assert.equal(frame.parts.length, 1);
  const cmd = frame.parts[0];
  assert.equal(cmd.op, 'drawEffect');
  assert.equal(cmd.child, 0);
  assert.equal(cmd.childByteOffset, 0 * IMAGE_CHILD_STRIDE);
  assert.equal(imageChildAddress(5), 80);
  assert.equal(cmd.container.children[0].pixels, 'a');
  assert.equal(cmd.width, 32);
  assert.equal(cmd.height, 8);
  assert.equal(cmd.x, 100 - 1);
  assert.equal(cmd.y, 50 - 1);
  // wide part 8000ffff191900ff00: p4=25, p5=0x19, p6=0, p7=0xff, p8=0
  assert.deepEqual(cmd.effectParams, { arg4: 25 << 2, arg5: 0x19 << 2, arg6: 0, arg7: 0xff, p8: 0x00 });
  assert.equal(cmd.mode, 0x10, 'p8=0 -> effect mode 0x10');

  // cell with F=0 draws nothing but is still a valid clamped target
  const empty = drawSpriteCell(record, [{ children }], { action: 1, dir: 0, cell: 0 });
  assert.deepEqual(empty.parts, []);
  assert.equal(empty.drawnCell, 0);
  assert.equal(empty.box.colX, -1);

  // sticky resolution: null slot falls back to the previous part's container
  const res = resolvePartImage([null], { image: 0, child: 1 }, 'PREV');
  assert.equal(res.container, 'PREV');

  // child addressing beyond the container children is reported unresolved (bounds guard)
  assert.equal(resolvePartImage([[{ width: 2, height: 2 }]], { image: 0, child: 4 }).container !== null, true);
  assert.equal(resolvePartImage([[{ width: 2, height: 2 }]], { image: 0, child: 4 }).childRecord, null);
});

test('draw commands: per-part mirror + wide effect transform fields (0x72274-0x72284, 0x72114-0x721a0)', () => {
  const children = [{ width: 8, height: 8 }, { width: 4, height: 4 }];
  const images = [{ children }];

  // narrow types 0/1/2 -> DM_DrawImage flip 0x10 / DM_DrawImageMirror 8 / 4
  // (the 0x12 SP_drawSprite hardcodes is the a9 ANCHOR, modelled as
  // NARROW_OPS-independent base.anchor = PART_ANCHOR)
  const narrowWire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x01,
    0x03,
    0x00, 0x0a, 0x02, 0xfd,
    0x20, 0x01, 0x05, 0x06,
    0x40, 0x02, 0x08, 0xf9]);
  const narrow = drawSpriteCell(parseSpriteRecord(narrowWire, 'narrow3'), images, { x: 40, y: 20 });
  assert.equal(narrow.parts.length, 3);
  assert.deepEqual(narrow.parts.map((p) => p.op), ['drawImage', 'drawImageMirror', 'drawImageMirror']);
  assert.deepEqual(narrow.parts.map((p) => p.mode), [0x10, 8, 4], 'NARROW_OPS flip-slot bytes (0x72280-0x72284, 0x72364; 0x12 was the anchor arg, now base.anchor)');
  assert.deepEqual(narrow.parts.map((p) => p.mirror), [false, true, true], 'per-part mirror flag');
  assert.deepEqual(narrow.parts.map((p) => p.image), [0, 0, 0], 'images[b0&0x1F] slot alias for drawSpriteParts');
  assert.deepEqual(narrow.parts.map((p) => [p.x, p.y]), [[42, 17], [45, 26], [48, 13]]);
  assert.deepEqual(narrow.parts.map((p) => p.childByteOffset), [10 * 16, 1 * 16, 2 * 16], 'images[slot]+child*16 binding kept');
  assert.deepEqual(narrow.parts.map((p) => p.child), [10, 1, 2]);
  assert.equal(narrow.parts.every((p) => p.container === images[0]), true, 'sticky container resolves for all parts (0x72258)');

  // wide parts: DM_DrawEffect transform fields from p4..p8 (0x72114-0x721a0).
  // s/SPR_CCTR cell0 is eight wide parts, tails 0x12/0x10/0x11 -> flip/plain/flip.
  const p2mode = (p) => ({ mode: p.mode, mirror: p.mirror });
  const cctr = parseSpriteRecord(synthesizeRecordBytes(byName.get('s/SPR_CCTR')), 's/SPR_CCTR');
  const wide = drawSpriteCell(cctr, images, { x: 0, y: 0 });
  assert.equal(wide.parts.length, 8);
  assert.equal(wide.parts.every((p) => p.op === 'drawEffect'), true);
  assert.deepEqual(wide.parts.map((p) => p.effectParams.p8), [0x12, 0x10, 0x10, 0x10, 0x11, 0x12, 0x10, 0x12]);
  const p0 = wide.parts[0];
  // MOVE (room-paint sweep): alpha is the p7 BYTE (alpha255), never pinned —
  // p0's p7 happens to be 0xff. Move back means: p7 stops reaching
  // GM_DrawEffectClip (0x72190).
  assert.deepEqual({ mode: p0.mode, scale: p0.scale, mirror: p0.mirror, alpha255: p0.alpha255 },
    { mode: 4, scale: 4, mirror: true, alpha255: 255 }, 'p8=0x12 -> selector 2 -> mode 4 (flip), scale p8>>2=4, p7 alpha byte');
  assert.equal(p0.angle, 180, 'p6<<1 rotation degrees (0x72150)');
  assert.equal(p0.transposed, false, '180 does not transpose');
  assert.deepEqual([p0.boxW, p0.boxH], [p0.anchorWidth, p0.anchorHeight], 'untransposed footprint == scaled box');
  assert.deepEqual([p0.left, p0.top], applyAnchor(p0.x, p0.y, p0.boxW, p0.boxH, 0x12),
    'scaled (108) wide parts are CENTRED (RotateEx leaf re-anchors 0x12 @0x4d698)');
  const p4 = wide.parts[4];
  assert.deepEqual({ mode: p4.mode, scale: p4.scale, mirror: p4.mirror }, { mode: 8, scale: 4, mirror: true },
    'p8=0x11 -> selector 1 -> mode 8 (0x72168)');
  assert.deepEqual(p2mode(wide.parts[1]), { mode: 0x10, mirror: false }, 'p8=0x10 -> selector 0 -> plain 0x10 (0x72148)');
  assert.deepEqual(p0.effectParams, { arg4: 27 << 2, arg5: 0x1b << 2, arg6: 0x5a << 1, arg7: 0xff, p8: 0x12 },
    'size/offset args p4<<2 / p5<<2 / p6<<1 / p7 verbatim (0x7213c/0x72140/0x7214c/0x72150)');
  assert.equal(p0.childByteOffset, 0);
  assert.equal(wide.parts[2].child, 1);
  assert.equal(wide.parts[2].childByteOffset, 16);
  assert.equal(wide.parts[6].child, 1, 'child binding images[slot]+child*16 preserved under effect transforms');
  assert.equal(wide.drawnCell, 0, 'cell 0 is already real content: no redirect');
});

test('first-frame selection: animation starting at cell>0 shows its first real cell', () => {
  // synthetic: 3 cells, cell0 F=0 (empty), cells 1-2 drawable
  const wire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x03,
    0x00,                            // cell0: F=0 empty
    0x01, 0x00, 0x05, 0x01, 0x02,   // cell1: narrow child 5
    0x01, 0x00, 0x06, 0x00, 0x00]); // cell2: narrow child 6
  const rec = parseSpriteRecord(wire, 'leadEmpty');
  assert.equal(getMaxFrame(rec, 0, 0), 2);
  assert.equal(firstNonEmptyCell(rec, 0, 0), 1, 'first real frame at cell 1');
  assert.equal(cellHasDrawables(rec.actions[0].dirs[0].cells[0]), false);

  const images = [{ children: Array.from({ length: 8 }, () => ({ width: 2, height: 2 })) }];
  const frame = drawSpriteCell(rec, images, { cell: 0 });
  assert.equal(frame.drawnCell, 1, 'clamped 0-target redirects to the first real cell');
  assert.equal(frame.parts.length, 1);
  assert.equal(frame.parts[0].child, 5);

  // out-of-range requests keep the native clamp base, then the same selection
  assert.equal(resolveDrawnCell(rec, 0, 0, 200).drawnCell, 0, 'resolveDrawnCell itself stays the raw 0x72024 clamp');
  assert.equal(drawSpriteCell(rec, images, { cell: 200 }).drawnCell, 1, 'overrun + empty cell0 -> first real cell');

  // raw native cell-0 behaviour is still reachable
  const raw = drawSpriteCell(rec, images, { cell: 0, firstFrame: false });
  assert.equal(raw.drawnCell, 0);
  assert.deepEqual(raw.parts, []);

  // motion state syncs with the selected frame: stepSprite continues from it
  const state = createMotionState();
  const stepped = stepSprite(rec, state, images, {});
  assert.equal(stepped.drawnCell, 1);
  assert.equal(state.cell, 2, 'animation advances from the first real cell');

  // all-empty direction stays blank (no redirect target exists)
  assert.equal(firstNonEmptyCell(rec, 0, 1), -1);
  const none = drawSpriteCell(rec, images, { dir: 1 });
  assert.equal(none.drawnCell, 0);
  assert.deepEqual(none.parts, []);

  // corpus: exactly the 11 (action,dir) pairs with leading empty cells
  const expected = [
    ['s/SPR_EVT_05', 0, 18], ['s/SPR_EVT_07', 0, 18], ['s/SPR_EVT_09', 0, 18],
    ['s/SPR_EVT_11', 0, 18], ['s/SPR_EVT_13', 0, 18], ['s/SPR_EVT_15', 0, 18], ['s/SPR_EVT_17', 0, 18],
    ['sao/SPR_AO_00', 2, 1], ['sao/SPR_AO_00', 5, 5],
    ['sao/SPR_AO_28', 1, 16], ['sao/SPR_AO_28', 2, 3],
  ];
  let found = 0;
  for (const def of parsed.sprites) {
    for (const act of def.actions) {
      if (act.empty) continue;
      for (const dr of act.dirs) {
        const first = dr.cells.findIndex((c) => c.partCount > 0 && c.parts.some((p) => p.skip !== true));
        if (first > 0) {
          found += 1;
          assert.ok(expected.some(([n, g, j]) => n === def.name && g === act.index && j === first),
            `${def.name} a${act.index}d${dr.index}: unexpected leading-empty dir (first=${first})`);
        }
      }
    }
  }
  assert.equal(found, expected.length, 'corpus leading-empty census matches the expected sample records');
  const wideImages = [{ children: Array.from({ length: 16 }, () => ({ width: 2, height: 2 })) }];
  for (const [name, action, firstCell] of expected) {
    const record = parseSpriteRecord(synthesizeRecordBytes(byName.get(name)), name);
    assert.equal(firstNonEmptyCell(record, action, 0), firstCell, `${name} action ${action}`);
    const drawn = drawSpriteCell(record, wideImages, { action, dir: 0, cell: 0 });
    assert.equal(drawn.drawnCell, firstCell, `${name} a${action}: first frame surfaces cell ${firstCell}`);
    assert.ok(drawn.parts.length > 0, `${name} a${action}: first real frame draws parts`);
    assert.ok(drawn.drawnCell <= getMaxFrame(record, action, 0), `${name} a${action}: selection stays in range`);
  }
  // the wide-effect transform fields travel with the surfaced first frame
  const ao = parseSpriteRecord(synthesizeRecordBytes(byName.get('sao/SPR_AO_00')), 'sao/SPR_AO_00');
  const aoFrame = drawSpriteCell(ao, wideImages, { action: 2, dir: 0, x: 300, y: 200 });
  assert.deepEqual(aoFrame.parts.map((p) => p.op), ['drawEffect']);
  assert.deepEqual({ ...aoFrame.parts[0].effectParams }, { arg4: 25 << 2, arg5: 0x19 << 2, arg6: 0, arg7: 0x20, p8: 0 },
    'sao/SPR_AO_00 a2c1 wide part effect args (p4=25 p5=0x19 p6=0 p7=0x20 p8=0)');
  assert.deepEqual({ mode: aoFrame.parts[0].mode, scale: aoFrame.parts[0].scale, mirror: aoFrame.parts[0].mirror },
    { mode: 0x10, scale: 0, mirror: false }, 'p8=0 -> plain effect mode 0x10');
  assert.deepEqual([aoFrame.parts[0].x, aoFrame.parts[0].y], [300 + 2, 200 - 40], 'part offsets apply with the transform');
  const no00 = parseSpriteRecord(synthesizeRecordBytes(byName.get('sno/SPR_NO_00')), 'sno/SPR_NO_00');
  assert.equal(firstNonEmptyCell(no00, 1, 0), -1, 'sno/SPR_NO_00 action 1 is wholly empty -> stays blank at cell 0');
});

test('caller flag extent anchors (0x72060-0x72358); room objects (0x12) ignore extents', () => {
  const record = parseSpriteRecord(synthesizeRecordBytes(byName.get('sno/SPR_NO_00')), 'sno/SPR_NO_00');
  const images = [[{ width: 4, height: 4 }]];
  const extents = { extentX: 11, extentY: 5 };
  const base = drawSpriteCell(record, images, { action: 0, cell: 0, x: 0, y: 0 }).parts[0];
  assert.deepEqual([base.x, base.y], [-1, -1], 'ROOM_DRAW_FLAGS applies no extent');
  const cases = [
    [DRAW_FLAGS.EXTENT_Y_POS, [-1, -1 + (5 >> 1)]],
    [DRAW_FLAGS.EXTENT_Y_NEG, [-1, -1 - (5 >> 1)]],
    [DRAW_FLAGS.EXTENT_X_POS, [-1 + (11 >> 1), -1]],
    [DRAW_FLAGS.EXTENT_X_NEG, [-1 - (11 >> 1), -1]],
  ];
  for (const [flags, [x, y]] of cases) {
    const cmd = drawSpriteCell(record, images, { action: 0, cell: 0, x: 0, y: 0, flags, extents }).parts[0];
    assert.deepEqual([cmd.x, cmd.y], [x, y], `flags 0x${flags.toString(16)}`);
  }
  assert.equal(ROOM_DRAW_FLAGS & (DRAW_FLAGS.EXTENT_Y_POS | DRAW_FLAGS.EXTENT_Y_NEG
    | DRAW_FLAGS.EXTENT_X_POS | DRAW_FLAGS.EXTENT_X_NEG), 0, '0x12 passes no extent bits');
});

test('resource pairing table (spec §3): every definition has its image container; ic is cursor-only', () => {
  const manifestNames = new Set(manifest.records.filter((r) => r.name).map((r) => r.name));
  assert.ok(manifestNames.size > 1000);
  const families = { sno: 0, sao: 0, s: 0 };
  for (const def of parsed.sprites) {
    families[def.family] += 1;
    assert.equal(imageOfDefinition(def.name), def.pairedImage);
    assert.ok(manifestNames.has(def.pairedImage), `${def.name}: ${def.pairedImage} missing from manifest`);
    // child indices must fit the paired container's children
    const childCount = manifest.records.find((r) => r.name === def.pairedImage).imageIds.length;
    for (const act of def.actions) for (const dr of act.dirs) for (const cell of dr.cells) {
      for (const part of cell.parts) {
        if (!part.skip) assert.ok(part.child < childCount, `${def.name}: child ${part.child} >= ${childCount}`);
      }
    }
  }
  assert.deepEqual(families, { sno: 242, sao: 51, s: 58 });
  const icOnly = parsed.containers.filter((c) => c.name.startsWith('ic/'));
  assert.equal(icOnly.length, 58, 'ic = image-only cursor containers, no sprite definition');
  assert.ok(icOnly.every((c) => c.pairedDefinition === null));
});

test('frame/motion spot checks match the hand-verified spec samples', () => {
  const sizes = { 'sno/SPR_NO_157': 11, 'sao/SPR_AO_03': 15, 's/SPR_EVT_18': 78 };
  for (const [name, size] of Object.entries(sizes)) {
    assert.equal(byName.get(name).byteLength, size, `${name} exact-EOF sample size (spec §1 hand-check)`);
    const record = parseSpriteRecord(synthesizeRecordBytes(byName.get(name)), name);
    assert.ok(record.exactEof);
  }
  assert.deepEqual(byName.get('s/SPR_C_0').actions.map((a) => a.dirCount), [1, 1, 4, 4, 1, 1, 4, 4, 1],
    'cursor sprite keeps 4-direction actions (spec §6)');
  assert.equal(byName.get('s/SPR_MAIN').actions.length, 40);
  assert.ok(byName.get('s/SPR_MAIN').actions.every((a) => a.dirCount === 3), 'SPR_MAIN = 40 actions x 3 dirs');
  assert.ok(byName.get('s/SPR_MAIN').actions.some((a) => a.dirs.some((d) => d.cells.some((c) => c.parts.some((p) => p.child === 118)))),
    's-family child indices reach 118 (i/IMG_MAIN has 119 children)');
  // table[N] preamble quirks: N=2 records carried verbatim
  assert.deepEqual(byName.get('s/SPR_CONN').header.table, [0, 0]);
  assert.deepEqual(byName.get('sao/SPR_AO_01').header.table, [5, 5]);
  const ao24 = parseSpriteRecord(synthesizeRecordBytes(byName.get('sao/SPR_AO_24')), 'sao/SPR_AO_24');
  assert.equal(ao24.header.tableLen, 2, 'N=2 preamble parses');
});

test('resource index keeps P1 exports intact and the parser loader guards its format', () => {
  const p1 = loadRoP2Sprites(audit);
  assert.equal(p1.definitionCount, 351);
  assert.equal(p1.containerCount, 109);
  assert.throws(() => loadRoP2ParsedSprites({ format: 'nope' }), /unexpected sprites-parsed/);
  assert.throws(() => loadRoP2ParsedSprites({
    format: 'roomofprey2-sprites-parsed-v1',
    sprites: [{ name: 'sno/SPR_NO_00', pairedImage: 'i/WRONG' }],
  }), /pairing mismatch/);
  assert.throws(() => loadRoP2Sprites({ format: 'x' }), /unexpected sprites.json/);
  const corpus = loadRoP2ParsedSprites(parsed, manifest);
  assert.equal(corpus.raw.summary.failing, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-surface-census.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-surface-census", async () => {
/** Pack-2 surface census: the native dispatch is pinned, and no surface can drop off silently.
 *
 * READ-ONLY census job (no src/, no headless, no browser). Pack 2's top-level
 * state dispatch is LoadFrame_Initialize @0x5b45c in
 * .analysis/rop2/native/assets/guest/libroomofprey2.arm32 (VA == file offset):
 *   sub r2,r2,#1 @0x5b480, cmp r2,#5 @0x5b484,
 *   addls pc,pc,r2,lsl#2 @0x5b488 -> table base 0x5b490 == PC+8.
 * The addls+4 fall-through slot @0x5b48c is the DEFAULT (out-of-range ->
 * @0x5b4b8, bx lr, nextFrame unwritten) -- it is NOT case 0. Six cases:
 * loadWhat 1..6 -> nextFrame {1,2,4,4,3,5} (lw5 = MAIN MENU). This is pack 2's
 * OWN dispatch (pack 1 has 10 cases @0x4d330 in libroomofprey1) -- the census
 * mirrors pack 1's SHAPE, never its list.
 *
 * Companions pinned the same way: step driver LoadFrame_Process @0x5b6f8
 * (sub @0x5b718, cmp #5 @0x5b71c, addls @0x5b720, base 0x5b728 = PC+8, default
 * -> @0x5b748) and Finalize LoadFrame_Finalize @0x5b628 (sub @0x5b654,
 * cmp #4 @0x5b658, addls @0x5b65c, base 0x5b664 = PC+8, default -> @0x5b6a4).
 * Every surface row lives in tests/fixtures/rop2-surface-census/surfaces.json
 * with status COMPARED / NAMED / UNCOMPARED; this file pins the dispatch words
 * and asserts each row names at least one test file that exists on disk.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('census dispatch: LoadFrame_Initialize @0x5b45c table (PC+8, +4 slot is DEFAULT)', () => {
  assert.equal(u32(0x5b480), 0xe2422001, 'sub r2,r2,#1 @0x5b480 (index = loadWhat-1)');
  assert.equal(u32(0x5b484), 0xe3520005, 'cmp r2,#5 @0x5b484 (loadWhat 1..6)');
  assert.equal(u32(0x5b488), 0x908ff102, 'addls pc,pc,r2,lsl#2 @0x5b488 (table base 0x5b490 = PC+8)');
  assert.equal(u32(0x5b48c), 0xea000009, 'fall-through @0x5b48c (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0x5b48c), 0x5b4b8, 'DEFAULT -> @0x5b4b8 (bx lr, nextFrame unwritten)');
  assert.equal(u32(0x5b4b8), 0xe12fff1e, 'bx lr @0x5b4b8');
});

test('census dispatch: loadWhat -> nextFrame arms (6 cases)', () => {
  assert.equal(branchTarget(0x5b490), 0x5b4bc, 'lw1 -> @0x5b4bc');
  assert.equal(branchTarget(0x5b494), 0x5b4d0, 'lw2 -> @0x5b4d0');
  assert.equal(branchTarget(0x5b498), 0x5b4e4, 'lw3 -> @0x5b4e4');
  assert.equal(branchTarget(0x5b49c), 0x5b4e4, 'lw4 -> @0x5b4e4 (shared with lw3)');
  assert.equal(branchTarget(0x5b4a0), 0x5b4f8, 'lw5 -> @0x5b4f8 (MAIN MENU path)');
  assert.equal(branchTarget(0x5b4a4), 0x5b4a8, 'lw6 -> @0x5b4a8');
  assert.equal(u32(0x5b4c4), 0xe3a02001, 'mov r2,#1 @0x5b4c4 (lw1 -> NF1)');
  assert.equal(u32(0x5b4d8), 0xe3a02002, 'mov r2,#2 @0x5b4d8 (lw2 -> NF2)');
  assert.equal(u32(0x5b4ec), 0xe3a02004, 'mov r2,#4 @0x5b4ec (lw3/4 -> NF4)');
  assert.equal(u32(0x5b500), 0xe3a02003, 'mov r2,#3 @0x5b500 (lw5 -> NF3 menu)');
  assert.equal(u32(0x5b4b0), 0xe3a02005, 'mov r2,#5 @0x5b4b0 (lw6 -> NF5)');
});

test('census dispatch: step driver @0x5b6f8 + Finalize @0x5b628 (PC+8 both)', () => {
  assert.equal(u32(0x5b718), 0xe2433001, 'sub r3,r3,#1 @0x5b718');
  assert.equal(u32(0x5b71c), 0xe3530005, 'cmp r3,#5 @0x5b71c (6 steps)');
  assert.equal(u32(0x5b720), 0x908ff103, 'addls @0x5b720 (base 0x5b728 = PC+8)');
  assert.equal(branchTarget(0x5b724), 0x5b748, 'DEFAULT @0x5b724 -> @0x5b748');
  assert.equal(u32(0x5b654), 0xe2433001, 'sub r3,r3,#1 @0x5b654');
  assert.equal(u32(0x5b658), 0xe3530004, 'cmp r3,#4 @0x5b658 (5 arms)');
  assert.equal(u32(0x5b65c), 0x908ff103, 'addls @0x5b65c (base 0x5b664 = PC+8)');
  assert.equal(branchTarget(0x5b660), 0x5b6a4, 'DEFAULT @0x5b660 -> @0x5b6a4');
});

test('census dispatch: hub child select words (S=9/7/8 on record)', () => {
  assert.equal(u32(0x74460), 0xe3a02009, 'mov r2,#9 @0x74460 (cursor0 -> EndMenu, S=9)');
  assert.equal(u32(0x744a0), 0xe3a02007, 'mov r2,#7 @0x744a0 (cursor1 -> CharMenu, S=7)');
  assert.equal(u32(0x74484), 0xe3a02008, 'mov r2,#8 @0x74484 (cursor2 -> KeywordMenu, S=8)');
  assert.equal(u32(0x56e44), 0xe350000b, 'cmp r0,#0xb @0x56e44 (findBlank => 12 slots)');
});

test('census: every surface row names at least one test file that exists', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop2-surface-census', 'surfaces.json'), 'utf8'));
  assert.ok(Array.isArray(fixture.surfaces) && fixture.surfaces.length >= 25,
    `census lists a full surface set (got ${fixture.surfaces?.length})`);
  const seen = new Set();
  for (const row of fixture.surfaces) {
    assert.ok(row.id && row.entry && row.status, `row has id/entry/status (${row.id})`);
    assert.ok(['COMPARED', 'NAMED', 'UNCOMPARED'].includes(row.status), `${row.id}: known status`);
    assert.ok(Array.isArray(row.tests), `${row.id}: tests is a list`);
    if (row.status === 'UNCOMPARED') {
      assert.equal(row.tests.length, 0, `${row.id}: UNCOMPARED rows name no test (loud, not silent)`);
    } else {
      assert.ok(row.tests.length > 0, `${row.id}: ${row.status} rows name >=1 test`);
    }
    for (const t of row.tests) {
      assert.ok(fs.existsSync(path.join(ROOT, t)), `${row.id}: test file exists (${t})`);
    }
    assert.ok(!seen.has(row.id), `surface id unique (${row.id})`);
    seen.add(row.id);
  }
  const uncompared = fixture.surfaces.filter((r) => r.status === 'UNCOMPARED').map((r) => r.id);
  // moving this back means rop2-timer-faithful no longer pins initTimeGameOver @0x435ec / STimerInit @0x396dc
  assert.deepEqual(uncompared.sort(), [],
    'UNCOMPARED set is empty (moving this back means rop2-timer-faithful no longer pins initTimeGameOver @0x435ec / STimerInit @0x396dc)');
});

test('census: dispatch tables fixture matches the words pinned above', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop2-surface-census', 'surfaces.json'), 'utf8'));
  const byName = Object.fromEntries(fixture.dispatch.tables.map((t) => [t.name, t]));
  assert.equal(byName['LoadFrame_Initialize @0x5b45c'].addls, '0x5b488');
  assert.equal(byName['LoadFrame_Initialize @0x5b45c'].base, '0x5b490');
  assert.deepEqual(byName['LoadFrame_Initialize @0x5b45c'].mapping,
    { 1: 1, 2: 2, 3: 4, 4: 4, 5: 3, 6: 5 });
  assert.ok(fixture.dispatch.appliedPcPlus8.includes('addls address + 8'), 'PC+8 application stated');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-terminal-start.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-terminal-start", async () => {
// [S01-06] Native EventMgr_Render @0x3fb08 executes tickEvent @0x3fb5c (running op26/op15)
// and immediately tests staffBusy @0x3fb84-0x3fb8c / tail-calls drawStaff @0x3fcd8 or
// branches @0x3fb80 to drawGameOver @0x3fce4 on the exact same event frame.
// EventMgr_drawStaff @0x3b874 advances progress 1 / Y 397 on that first frame.
// GameFrame_loadGameOver @0x43c98 + drawGameOver advances its frame counter to 1 immediately.
// GameFrame_PlaytimePause @0x42f98 is idempotent on repeated resume (cmp r3, r6 @0x42fb0; beq @0x42fd0),
// charging elapsed wall clock time once per outer frame (50ms per frame).

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const frameLoopSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'host', 'frame-loop.js'), 'utf8');
const runLifecycleSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'host', 'run-lifecycle.js'), 'utf8');

test('S01-06: app.js mounts gameover and credits immediately after session tick', () => {
  const sliceStart = frameLoopSrc.indexOf('function applyRop2IdleRenderVerdicts(');
  assert.ok(sliceStart >= 0, 'applyRop2IdleRenderVerdicts exists in the modular frame loop');
  const sliceEnd = frameLoopSrc.indexOf('function runRop2IdleProcessFrame(', sliceStart);
  assert.ok(sliceEnd > sliceStart, 'runRop2IdleProcessFrame follows applyRop2IdleRenderVerdicts');
  const sliceBody = frameLoopSrc.slice(sliceStart, sliceEnd);

  // Assert that after session.tick(), animSnap checks mount gameover and credits
  assert.match(
    sliceBody,
    /if \(animSnap\.wait === 'gameover'\) \{\s*c\.ensureRop2GameOverMount\?\.\(\);\s*\} else if \(animSnap\.wait === 'credits'\) \{\s*c\.ensureRop2CreditsMount\?\.\(\);\s*\}/,
    'newly created gameover and credits owners must be mounted immediately after the VM tick'
  );
});

test('S01-06: native EventMgr_Render dispatches drawStaff and drawGameOver on the op frame; PlaytimePause idempotent', () => {
  const binPath = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  if (fs.existsSync(binPath)) {
    const buf = fs.readFileSync(binPath);
    // 0x3fb5c: bl EventMgr_tickEvent
    assert.equal(buf.readUInt32LE(0x3fb5c) >>> 24, 0xeb, 'bl tickEvent');
    // 0x3fb80: bne drawGameOver branch target
    assert.equal(buf.readUInt32LE(0x3fb80) >>> 28, 0x1, 'bne drawGameOver');
    // 0x3fb8c: bne drawStaff branch target
    assert.equal(buf.readUInt32LE(0x3fb8c) >>> 28, 0x1, 'bne drawStaff');
    // 0x42fb0: cmp r3, r6 in GameFrame_PlaytimePause (idempotence check)
    assert.equal(buf.readUInt32LE(0x42fb0), 0xe1530006, 'cmp r3, r6 @0x42fb0');
    // 0x42fb8: beq 0x42fd0 in GameFrame_PlaytimePause
    assert.equal(buf.readUInt32LE(0x42fb8), 0x0a000004, 'beq 0x42fd0 @0x42fb8');
  }
});

function createSession(instructions) {
  const maps = [
    {
      id: 0,
      imageId: 0,
      functions: {
        count: 1,
        chunks: [{ id: 0, instructions }],
      },
      conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      sprites: [],
    },
  ];
  const dims = new Map([[0, { w: 275, h: 206 }]]);
  return new RoP2GameSession({ maps, sprites: [], imageDimensions: dims, gamePack: ROP2_PACK, clearCount: 0 });
}

test('S01-06: immediate gameover mount starts animation at frame 1 and charges play time once (50ms, not 100ms)', () => {
  // This lock pins the 50 ms native tick; pin the shared cadence so an earlier
  // suite's frame period cannot leak into the adapter's frame clock.
  setRoP2FrameSliceMs(50);
  // op10 delay 1 -> op15 gameover (ending 11)
  const instructions = [
    { opcode: 10, operands: Uint8Array.from([1]), offset: 0 },
    { opcode: 15, operands: Uint8Array.from([11]), offset: 2 },
  ];
  const session = createSession(instructions);
  session.loadMap(0);
  session.funcQueue = [{ id: 0, pc: 0, instructions }];
  session.pump();
  assert.equal(session.wait, 'delay');

  session.game.playTimeMs = 450;

  let sessionTickedThisSlice = false;
  const ctx = {
    session: {
      gameoverId: () => (session.wait === 'gameover' ? session.pendingRequest?.id ?? 11 : null),
      gameoverPlayFrame: (ms) => session.accruePlayTime(ms),
      gameoverChapterFrame: (ms) => session.accrueChapterTime(ms),
    },
  };
  const adapter = createRoP2GameOverAdapter(ctx);

  // --- Frame 1 (50ms slice): delay expires, op15 runs inside session.tick ---
  sessionTickedThisSlice = true;
  session.tick(50);
  assert.equal(session.wait, 'gameover');
  // session.tick charged 50ms: 450 -> 500
  assert.equal(session.game.playTimeMs, 500, 'session.tick charged 50ms for this slice');

  // Immediate mount in rop2GameSlice with skipInitialClockCharge
  adapter.mount({ endingId: 11, skipInitialClockCharge: sessionTickedThisSlice });
  assert.equal(adapter.status().mounted, true);

  // Adapter tick at end of rop2GameSlice
  adapter.tick(50);
  // Animation advanced immediately on the op15 frame
  assert.equal(adapter.status().frame, 1, 'gameover animation advanced to frame 1 on op15 frame');
  // Play time was NOT charged twice on this frame
  assert.equal(session.game.playTimeMs, 500, 'play time remains 500ms (charged once across the frame)');

  // --- Frame 2 (subsequent 50ms slice): wait is gameover, session does not tick ---
  sessionTickedThisSlice = false;
  adapter.tick(50);
  assert.equal(adapter.status().frame, 2, 'gameover animation advanced to frame 2 on next frame');
  assert.equal(session.game.playTimeMs, 550, 'play time accrued 50ms on second frame (total 550ms)');
});

test('S01-06: immediate credits mount starts animation at y 397 / progress 1 and charges play time once (50ms, not 100ms)', () => {
  // This lock pins the 50 ms native tick; pin the shared cadence so an earlier
  // suite's frame period cannot leak into the adapter's frame clock.
  setRoP2FrameSliceMs(50);
  // op10 delay 1 -> op26 staff roll
  const instructions = [
    { opcode: 10, operands: Uint8Array.from([1]), offset: 0 },
    { opcode: 26, operands: Uint8Array.from([]), offset: 2 },
  ];
  const session = createSession(instructions);
  session.loadMap(0);
  session.funcQueue = [{ id: 0, pc: 0, instructions }];
  session.pump();
  assert.equal(session.wait, 'delay');

  session.game.playTimeMs = 1450;

  let sessionTickedThisSlice = false;
  const ctx = {
    session: {
      creditsPlayFrame: (ms) => session.accruePlayTime(ms),
      creditsChapterFrame: (ms) => session.accrueChapterTime(ms),
    },
    content: () => ({}),
  };
  const adapter = createRoP2CreditsAdapter(ctx);

  // --- Frame 1 (50ms slice): delay expires, op26 runs inside session.tick ---
  sessionTickedThisSlice = true;
  session.tick(50);
  assert.equal(session.wait, 'credits');
  // session.tick charged 50ms: 1450 -> 1500
  assert.equal(session.game.playTimeMs, 1500, 'session.tick charged 50ms for this slice');

  // Immediate mount in rop2GameSlice with skipInitialClockCharge
  adapter.mount({ text: 'Credits\nRoll', skipInitialClockCharge: sessionTickedThisSlice, lineCount: 10 });
  assert.equal(adapter.status().mounted, true);

  // Adapter tick at end of rop2GameSlice
  adapter.tick(50);
  // Animation advanced immediately on the op26 frame: progress 1, scrollY 397
  assert.equal(adapter.status().frame, 1, 'credits animation advanced to progress 1 on op26 frame');
  assert.equal(adapter.status().scrollY, 397, 'credits roll scrollY position is 397 on frame 1');
  assert.equal(adapter.status().progress, 1, 'credits progress is 1 on frame 1');
  // Play time was NOT charged twice on this frame
  assert.equal(session.game.playTimeMs, 1500, 'play time remains 1500ms (charged once across the frame)');

  // --- Frame 2 (subsequent 50ms slice): wait is credits, session does not tick ---
  sessionTickedThisSlice = false;
  adapter.tick(50);
  assert.equal(adapter.status().frame, 2, 'credits animation advanced to progress 2 on next frame');
  assert.equal(adapter.status().scrollY, 394, 'credits roll scrollY position is 394 on frame 2');
  assert.equal(adapter.status().progress, 2, 'credits progress is 2 on frame 2');
  assert.equal(session.game.playTimeMs, 1550, 'play time accrued 50ms on second frame (total 1550ms)');
});

test('S01-06: selectable frame rates (142, 100, 76, 62, 52, 50ms) charge exactly one elapsed span per slice on real rop2GameSlice', () => {
  const mapsPath = fs.existsSync(path.join(ROOT, 'public', 'assets2', 'maps.json'))
    ? path.join(ROOT, 'public', 'assets2', 'maps.json')
    : path.join(ROOT, '.analysis', 'rop2', 'assets', 'maps.json');
  const mapsJson = JSON.parse(fs.readFileSync(mapsPath, 'utf8'));
  const contentPath = fs.existsSync(path.join(ROOT, 'public', 'assets2', 'content.json'))
    ? path.join(ROOT, 'public', 'assets2', 'content.json')
    : path.join(ROOT, '.analysis', 'rop2', 'assets', 'content.json');
  const contentJson = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const imgDims = new Map(Array.from({ length: 150 }, (_, i) => [i, { w: 275, h: 206 }]));

  function setupGameOverHost(periodMs, initialPlayTimeMs, hooks = {}) {
    const session = new RoP2GameSession({
      maps: vmMaps, sprites: [], imageDimensions: imgDims, gamePack: ROP2_PACK, clearCount: 0,
    });
    session.loadMap(5);
    const sc5 = scenario.byScene.get(5);
    const f3Chunk = sc5.functions.chunks.find((c) => c.id === 3);
    const f3Ins = decodeRoP2FunctionBytes(Uint8Array.from(Buffer.from(f3Chunk.hex, 'hex')));

    session.wait = null;
    session.funcQueue = [{ id: 3, pc: 44, instructions: f3Ins }];
    session.game.playTimeMs = initialPlayTimeMs;

    const canvas = { dataset: {} };
    const rop2KeyLatch = createRoP2KeyLatch();
    const rop2 = { session, advanceRoomTick: () => false };
    const rop2Host = {
      title: { tick() {} },
      select: { tick() {} },
      acquisition: { tick() {} },
      gameover: null,
      credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
      audio: { noteGesture() {}, handle() {} },
    };
    const rop2Hud = { eventZones: {} };
    const factory = buildHostHarness();
    const host = factory(
      rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
      { isOpen: () => false }, { open: false }, 0, () => false, { isCurrent: () => true }, 1,
      rop2NativeKeyForBrowserKey, rop2KeyIntent
    );
    rop2Host.gameover = createRoP2GameOverAdapter({
      session: {
        ...host.rop2Session,
        gameoverFlushEndings: () => {
          hooks.onFlush?.(session.game.playTimeMs, session.game);
        },
        gameoverResolve: () => {
          hooks.onResolve?.();
        },
        gameoverFinish: (endingId, dest) => {
          hooks.onFinish?.(endingId, dest);
        },
      },
      content: () => contentJson,
      ctx: { fillRect: () => {} },
      assets: () => ({}),
      gameplayCadence: () => periodMs,
    });
    host.setSliceMs(periodMs);

    return { session, host, rop2Host, canvas };
  }

  function setupTrueEndingCreditsHost(periodMs, initialPlayTimeMs, hooks = {}) {
    const session = new RoP2GameSession({
      maps: vmMaps, sprites: [], imageDimensions: imgDims, gamePack: ROP2_PACK, clearCount: 0,
    });
    session.loadMap(124);

    // Play through shipped scene 124 without queue injection to reach op26
    while (!(session.funcQueue[0]?.id === 1 && session.funcQueue[0]?.pc === 17)) {
      if (session.wait === 'dialogue') session.requestDialogueAdvance(() => true);
      session.tick(50);
    }
    // Step 29 ticks of the 30-tick delay ahead of op26
    for (let i = 0; i < 29; i++) {
      session.tick(50);
    }
    assert.equal(session.wait, 'delay');
    assert.equal(session.funcQueue[0].pc, 17);

    // Set the initial playtime right before op26 executes
    session.game.playTimeMs = initialPlayTimeMs;

    const canvas = { dataset: {} };
    const rop2KeyLatch = createRoP2KeyLatch();
    const rop2 = { session, advanceRoomTick: () => false };
    const rop2Host = {
      title: { tick() {} },
      select: { tick() {} },
      acquisition: { tick() {} },
      gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
      credits: null,
      audio: { noteGesture() {}, handle() {} },
    };
    const rop2Hud = { eventZones: {} };
    const factory = buildHostHarness();
    const host = factory(
      rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
      { isOpen: () => false }, { open: false }, 0, () => false, { isCurrent: () => true }, 1,
      rop2NativeKeyForBrowserKey, rop2KeyIntent
    );
    rop2Host.credits = createRoP2CreditsAdapter({
      session: {
        ...host.rop2Session,
        creditsFinished: () => {
          hooks.onFinished?.(session.game.playTimeMs);
          session.resolveCredits();
        },
      },
      content: () => contentJson,
      ctx: { fillRect: () => {} },
      assets: () => ({}),
      gameplayCadence: () => periodMs,
    });
    host.setSliceMs(periodMs);

    return { session, host, rop2Host, canvas };
  }

  // 1. Shipped Scene 5 Gameover across selectable periods: 142, 100, 76, 62, 52, 50 ms
  {
    const testCases = [
      { period: 142, init: 900, s1: 1042, s2: 1184 },
      { period: 100, init: 900, s1: 1000, s2: 1100 },
      { period: 76,  init: 900, s1: 976,  s2: 1052 },
      { period: 62,  init: 900, s1: 962,  s2: 1024 },
      { period: 52,  init: 900, s1: 952,  s2: 1004 },
      { period: 50,  init: 450, s1: 500,  s2: 550 },
    ];
    for (const tc of testCases) {
      const { session, host, rop2Host } = setupGameOverHost(tc.period, tc.init);
      // Slice 1: rop2GameSlice triggers op15, mounts gameover adapter, ticks adapter
      host.rop2GameSlice();
      assert.equal(session.wait, 'gameover');
      assert.equal(rop2Host.gameover.status().mounted, true);
      assert.equal(rop2Host.gameover.status().frame, 1, `gameover ${tc.period}ms frame == 1`);
      assert.equal(session.game.playTimeMs, tc.s1, `gameover ${tc.period}ms slice 1`);

      // Slice 2: terminal wait, rop2GameSlice runs without session tick, ticks adapter
      host.rop2GameSlice();
      assert.equal(rop2Host.gameover.status().frame, 2, `gameover ${tc.period}ms frame == 2`);
      assert.equal(session.game.playTimeMs, tc.s2, `gameover ${tc.period}ms slice 2`);
    }
  }

  // 2. Shipped Scene 124 True Ending Credits across selectable periods: 142, 100, 76, 62, 52, 50 ms
  {
    const testCases = [
      { period: 142, init: 2900, s1: 3042, s2: 3184 },
      { period: 100, init: 2900, s1: 3000, s2: 3100 },
      { period: 76,  init: 2900, s1: 2976, s2: 3052 },
      { period: 62,  init: 2900, s1: 2962, s2: 3024 },
      { period: 52,  init: 2900, s1: 2952, s2: 3004 },
      { period: 50,  init: 1450, s1: 1500, s2: 1550 },
    ];
    for (const tc of testCases) {
      const { session, host, rop2Host } = setupTrueEndingCreditsHost(tc.period, tc.init);
      // Slice 1: rop2GameSlice delay expires, op26 triggers, mounts credits adapter, ticks adapter
      host.rop2GameSlice();
      assert.equal(session.wait, 'credits');
      assert.equal(rop2Host.credits.status().mounted, true);
      assert.equal(rop2Host.credits.status().progress, 1, `credits ${tc.period}ms progress == 1`);
      assert.equal(session.game.playTimeMs, tc.s1, `credits ${tc.period}ms slice 1`);

      // Slice 2: terminal wait, rop2GameSlice runs without session tick, ticks adapter
      host.rop2GameSlice();
      assert.equal(rop2Host.credits.status().progress, 2, `credits ${tc.period}ms progress == 2`);
      assert.equal(session.game.playTimeMs, tc.s2, `credits ${tc.period}ms slice 2`);
    }
  }

  // 3. Complete True Ending Credits lifecycle with actual VFS roll text across all selectable rates
  //    (681 roll slices + 682nd post-freeStaff release/resume slice: init + 682 * period; S17-03)
  {
    for (const tc of [
      { period: 142, init: 2900, expectedFinal: 99744 },
      { period: 100, init: 2900, expectedFinal: 71100 },
      { period: 76,  init: 2900, expectedFinal: 54732 },
      { period: 62,  init: 2900, expectedFinal: 45184 },
      { period: 52,  init: 2900, expectedFinal: 38364 },
      { period: 50,  init: 2900, expectedFinal: 37000 },
    ]) {
      let creditsFinishedCalled = false;
      const { session, host, rop2Host } = setupTrueEndingCreditsHost(tc.period, tc.init, {
        onFinished: () => { creditsFinishedCalled = true; },
      });
      // Slice 1: mounts credits adapter
      host.rop2GameSlice();
      rop2Host.credits.paint();

      let slices = 1;
      while (!rop2Host.credits.status().free && slices < 1000) {
        host.rop2GameSlice();
        rop2Host.credits.paint();
        slices++;
      }
      assert.equal(rop2Host.credits.status().free, true, `credits free at ${tc.period}ms`);
      assert.equal(creditsFinishedCalled, true, `creditsFinished called at ${tc.period}ms`);
      assert.equal(session.game.playTimeMs, tc.expectedFinal, `complete credits roll final playtime at ${tc.period}ms`);

      // Test real creditsFinished/resolveCredits and subsequent shipped script frames:
      // must advance exactly one span (tc.period), not 2x (regression check).
      const beforeSubsequent = session.game.playTimeMs;
      host.rop2GameSlice();
      rop2Host.credits.paint();
      const delta = session.game.playTimeMs - beforeSubsequent;
      assert.equal(delta, tc.period, `subsequent slice advances exactly one span (${tc.period}ms), got ${delta}`);
    }
  }

  // 4. Complete Scene 5 GameOver modal lifecycle across all selectable rates and real save bytes
  {
    for (const tc of [
      { period: 142, init: 900, expectedSaved: 8994 },
      { period: 100, init: 900, expectedSaved: 6600 },
      { period: 76,  init: 900, expectedSaved: 5232 },
      { period: 62,  init: 900, expectedSaved: 4434 },
      { period: 52,  init: 900, expectedSaved: 3864 },
      { period: 50,  init: 900, expectedSaved: 3750 },
    ]) {
      let savedAt = null;
      let savedGame = null;
      let resolvedSeamCalled = false;
      let finishedDestination = null;
      const { session, host, rop2Host } = setupGameOverHost(tc.period, tc.init, {
        onFlush: (ms, game) => { savedAt = ms; savedGame = { ...game, playTimeMs: ms }; },
        onResolve: () => { resolvedSeamCalled = true; },
        onFinish: (endingId, dest) => { finishedDestination = dest; },
      });

      let slices = 0;
      let modalOpenSlice = null;
      let slice58SaveStep = null;
      let slice58SavedAt = undefined;
      let slice58Dismissed = null;
      while (savedAt === null && slices < 150) {
        host.rop2GameSlice();
        rop2Host.gameover.paint();
        slices++;
        if (modalOpenSlice === null && rop2Host.gameover.status().lastEvents.includes('modal-open')) {
          modalOpenSlice = slices;
        }
        if (slices === 58) {
          slice58SaveStep = rop2Host.gameover.status().saveStep;
          slice58SavedAt = savedAt;
          slice58Dismissed = rop2Host.gameover.dismiss();
        }
      }
      assert.equal(modalOpenSlice, 57, `modal-open at slice 57 (QuikSave_OnMsgOpen 0x45b08/0x45b28 sets saveStep 3)`);
      assert.equal(slice58SaveStep, 2, `first subsequent QuikSave render reaches saveStep 2 at slice 58 (SysMenu_ProcessSave 0x4652c/0x465ac 3->2)`);
      assert.equal(slice58SavedAt, null, `slice 58 has no write (SysMenu_ProcessSave does not save at step 3)`);
      assert.equal(slice58Dismissed, false, `slice 58 ignores dismissal (QuikSave_KeyPressed 0x45aa4 rejects saveStep != 1)`);
      assert.equal(slices, 59, `modal reaches saveStep 1 at slice 59 (SysMenu_ProcessSave 0x46560/0x46594 persists and sets step 1)`);
      assert.equal(savedAt, tc.expectedSaved, `saved play time at ${tc.period}ms`);
      assert.equal(rop2Host.gameover.status().saveStep, 1, `saveStep 1 reached at ${tc.period}ms`);

      // Verify real save bytes: playTimeMs in encoded run record at 0x1EA
      const encoded = encodeRunSave(savedGame ?? session.game);
      const decoded = decodeRunSave(encoded);
      assert.equal(decoded.playTimeMs, tc.expectedSaved, `decoded playTimeMs matches expected ${tc.expectedSaved}`);
      assert.equal(Buffer.from(encoded).readUInt32LE(0x1EA), tc.expectedSaved, `real save bytes at 0x1EA match ${tc.expectedSaved}`);

      // Dismiss modal via input
      const dismissed = rop2Host.gameover.dismiss();
      assert.equal(dismissed, true, 'modal dismiss accepted at saveStep 1');

      while (!finishedDestination && slices < 200) {
        host.rop2GameSlice();
        rop2Host.gameover.paint();
        slices++;
      }
      assert.equal(resolvedSeamCalled, true, 'gameoverResolve called');
      assert.equal(finishedDestination?.kind, 'script-resume', 'ending 11 finish destination is script-resume');
    }
  }

  // 5. Cadence carry & remount coverage for GameOver and Credits adapters
  {
    // GameOver runs at gameplay cadence (e.g. 62ms): 1 frame per slice with no spurious carry burst
    const goAdapter = createRoP2GameOverAdapter({
      content: () => contentJson,
      ctx: { fillRect: () => {} },
      assets: () => ({}),
      gameplayCadence: () => 62,
    });
    assert.equal(goAdapter.mount({ endingId: 5 }), true);
    goAdapter.tick(62); // exactly 1 frame at 62ms cadence
    assert.equal(goAdapter.status().frame, 1);
    assert.equal(goAdapter.unmount(), true);
    assert.equal(goAdapter.status().mounted, false);

    // Remount ending 7 (rewind ending)
    let rewindFinished = null;
    goAdapter.mount({
      endingId: 7,
      skipInitialClockCharge: false,
    });
    assert.equal(goAdapter.status().mounted, true);
    assert.equal(goAdapter.status().endingId, 7);
    goAdapter.tick(62);
    assert.equal(goAdapter.status().frame, 1);

    // Credits runs at gameplay cadence (e.g. 76ms): sub-slice carries cleanly and advances at cadence
    const crAdapter = createRoP2CreditsAdapter({
      content: () => contentJson,
      ctx: { fillRect: () => {} },
      assets: () => ({}),
      gameplayCadence: () => 76,
    });
    assert.equal(crAdapter.mount({ text: 'A;B;C' }), true);
    crAdapter.tick(76); // exactly 1 frame at 76ms cadence
    assert.equal(crAdapter.status().frame, 1);
    assert.equal(crAdapter.unmount(), true);
    assert.equal(crAdapter.status().mounted, false);

    crAdapter.mount({ text: 'D;E;F' });
    assert.equal(crAdapter.status().mounted, true);
    crAdapter.tick(38); // sub-slice: 38ms < 76ms -> 0 frames, carries 38ms
    assert.equal(crAdapter.status().frame, 0);
    crAdapter.tick(38); // 38 + 38 = 76ms -> 1 frame
    assert.equal(crAdapter.status().frame, 1);
  }

  // 6. Killer check: Mutant that forces rop2SessionTickedThisSlice = false after tick MUST FAIL
  {
    const { session: mSession, host: mHost } = setupGameOverHost(100, 900);
    const origEnsureGameOverMount = mHost.c.ensureRop2GameOverMount;
    mHost.c.ensureRop2GameOverMount = (...args) => {
      mHost.c.state.frame.sessionTickedThisSlice = false;
      return origEnsureGameOverMount.apply(mHost.c, args);
    };
    mHost.rop2GameSlice();
    // Under the mutant, slice 1 charged duplicate 100ms (900 -> 1100 instead of 1000)
    assert.equal(mSession.game.playTimeMs, 1100, 'MUTANT KILLED: host-flag mutant charged duplicate 100ms on mount slice!');
  }

  // 7. Assert host mount wiring in the modular run-lifecycle lane
  assert.match(
    runLifecycleSrc,
    /function ensureRoP2GameOverMount[\s\S]*?mount\(\{\s*endingId:\s*id,\s*skipInitialClockCharge:\s*c\.state\.frame\.sessionTickedThisSlice/,
    'run-lifecycle ensureRoP2GameOverMount passes skipInitialClockCharge: c.state.frame.sessionTickedThisSlice'
  );
  assert.match(
    runLifecycleSrc,
    /function ensureRop2CreditsMount[\s\S]*?mount\(\{\s*skipInitialClockCharge:\s*c\.state\.frame\.sessionTickedThisSlice/,
    'run-lifecycle ensureRop2CreditsMount passes skipInitialClockCharge: c.state.frame.sessionTickedThisSlice'
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-text-audit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-text-audit", async () => {
/** RoP2 text-opcode + HF glyph AUDIT (headless, raster read-back; no browser).
 *
 * The dialogue wait was re-homed from op21 onto the real text opcodes
 * (EventMgr_setTextScript @0x3e3fc cases 37/38/39/41/42/43/44/45), exposing
 * ~10,172 text ops where the port had previously shown text only at the 113
 * op21 sites. These oracles audit the WHOLE corpus those opcodes reference:
 *
 *  A. TEXT-OP GEOMETRY + PAGE INTEGRITY (every scene's function banks):
 *     - the site count per case and the text id slot match the corrected
 *       EventMgr_setTextScript sub-table (@0x3e424 `sub r5,r5,#0x25` /
 *       `addls pc,pc,r5,lsl #2`; slot map re-read at @0x3e4b8/0x3e4f4/
 *       0x3e598/0x3e5d0) — 37:{0,2} 38:{2,0} 39:{2,0} 41:{0,2} 42:{1,+5}
 *       43:{1,0} 44:{0,4} 45:{0,1};
 *     - EVERY id resolves in its own scene bank (no silent textMissing draw);
 *     - every character of every string survives the layout exactly once, in
 *       order, across pages (no dropped, duplicated or reordered glyph page);
 *     - every multi-page string really exists and the render page helpers
 *       serve every page (the port's host currently paints page 0 only and
 *       drops the rest — the native page advance is one OK key per page:
 *       `EventMgr_keyPressedInTextBox @0x3d23c` walks the line cursor +0x80
 *       and closes only at the whole string).
 *
 *  B. GLYPH READ-BACK over the characters these 10,172 ops actually use:
 *     loads the SERVED atlas (the exact bytes boot.js feeds createBitmapFont)
 *     and, for every ASCII/Korean character in the corpus strings, reads the
 *     raster bytes back and asserts the glyph is present with ink inside the
 *     native advance window (ASCII cols 0..5, Korean cols 0..10; the
 *     unnormalized (right,left) HFK row order puts ink in cols 11..15). A
 *     character that never appeared in the old 113 op21 strings is exercised
 *     here for the first time.
 *
 * Skips cleanly when the read-only corpus / staged atlas are absent.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const MAPS = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => path.join(ROOT, p)).find((p) => fs.existsSync(p));
const PAYLOAD = path.join(ROOT, 'public', 'assets2', 'font-glyphs.json');
const STAGED = fs.existsSync(PAYLOAD);

/** EventMgr_setTextScript @0x3e3fc sub-table: outer opcode -> { idSlot, boxMode }. */
const TEXT_OPS = Object.freeze({
  37: { idSlot: 0, boxMode: 2 },
  38: { idSlot: 2, boxMode: 0 },
  39: { idSlot: 2, boxMode: 0 },
  41: { idSlot: 0, boxMode: 2 },
  42: { idSlot: 1, boxMode: '+5' },
  43: { idSlot: 1, boxMode: 0 },
  44: { idSlot: 0, boxMode: 4 },
  45: { idSlot: 0, boxMode: 1 },
});
const TEXT_OP_CODES = Object.keys(TEXT_OPS).map(Number);
const OP_SET = new Set(TEXT_OP_CODES);

/** The port's standard dialogue box page (STANDARD_TEXT.maxLines). The true
 *  native lines-per-page for the 57px box was NOT pinned from the image; the
 *  audit below only requires that whatever the host pages at, NO page or glyph
 *  is lost, and that multi-page strings really exist. */
const PORT_LINES_PER_PAGE = DIALOGUE_MAX_LINES;

function sceneStringMap(maps) {
  const byScene = new Map();
  for (const scene of maps.scenes) {
    byScene.set(scene.id, new Map((scene.strings?.entries ?? []).map((e) => [e.id, e.text])));
  }
  return byScene;
}

function walkTextOps(maps) {
  const byScene = sceneStringMap(maps);
  const ops = [];
  for (const scene of maps.scenes) {
    const byId = byScene.get(scene.id);
    for (const chunk of scene.functions?.chunks ?? []) {
      let ins;
      try { ins = decodeRoP2Function(chunk.hex, { mapId: scene.id, chunkId: chunk.id }); }
      catch { continue; }
      for (const i of ins) if (OP_SET.has(i.opcode)) ops.push({ sceneId: scene.id, chunkId: chunk.id, ins: i, byId });
    }
  }
  return ops;
}

/** Meaningful (non-whitespace) drawable chars: the raw string minus `;`
 *  breaks, 0x60 pause and the eight CTT colour escapes. Greedy wrap may drop
 *  LEADING spaces on a wrapped line, so only the non-space stream is
 *  comparable across layouts. */
function drawableChars(text) {
  const COLOR = new Set(['&', '|', '$', '{', '}', "'", '\\', '"']);
  const out = [];
  for (const tok of tokenizeRoP2(text)) {
    if (tok.type === 'glyph' && tok.char !== ' ' && !COLOR.has(tok.char)) out.push(tok.char);
  }
  return out;
}

function layoutGlyphs(layout) {
  const out = [];
  for (const page of layout.pages) {
    for (const line of page.lines) {
      for (const it of line.items) if (it.kind === 'glyph' && it.char !== ' ') out.push(it.char);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// A. Corpus text-op geometry + page integrity
// ---------------------------------------------------------------------------

test('rop2 text ops: all 10,173 sites resolve their own scene string (no textMissing draw)', { skip: !MAPS }, () => {
  const maps = JSON.parse(fs.readFileSync(MAPS, 'utf8'));
  const ops = walkTextOps(maps);
  const perOp = new Map(TEXT_OP_CODES.map((op) => [op, 0]));
  const unresolved = [];
  const empty = [];
  const scenes = new Set();
  for (const { sceneId, chunkId, ins, byId } of ops) {
    const spec = TEXT_OPS[ins.opcode];
    perOp.set(ins.opcode, perOp.get(ins.opcode) + 1);
    const id = ins.operands[spec.idSlot];
    const text = byId.get(id);
    if (text === undefined) unresolved.push({ sceneId, chunkId, op: ins.opcode, id });
    else if (text.length === 0) empty.push({ sceneId, chunkId, op: ins.opcode, id });
    else scenes.add(sceneId);
  }
  // [vm-parity] 10173: 90:53's op43[4,134] @41 decodes again (op33 is always
  // 4 bytes, `mov r2,#4` @0x3ae48 — the per-chunk exemption is gone).
  assert.equal(ops.length, 10173, 'corpus text-op census (37/38/39/41/42/43/44/45)');
  assert.deepEqual(
    Object.fromEntries([...perOp.entries()].sort((a, b) => a[0] - b[0])),
    { 37: 298, 38: 278, 39: 3344, 41: 199, 42: 118, 43: 5897, 44: 15, 45: 24 }, // [vm-parity] +1 op43: 90:53's op43[4,134]
    'per-case site counts',
  );
  assert.equal(scenes.size, 154, 'text ops span 154 scenes');
  assert.equal(unresolved.length, 0, `every referenced text id resolves in its own scene bank (offenders: ${JSON.stringify(unresolved.slice(0, 5))})`);
  assert.equal(empty.length, 0, 'no referenced string is empty (would draw nothing)');
});

test('rop2 text layout: every corpus string lays out to pages that reproduce it exactly once, in order', { skip: !MAPS }, () => {
  const maps = JSON.parse(fs.readFileSync(MAPS, 'utf8'));
  const ops = walkTextOps(maps);
  const multi = [];
  let sites = 0;
  for (const { sceneId, chunkId, ins, byId } of ops) {
    const spec = TEXT_OPS[ins.opcode];
    const text = byId.get(ins.operands[spec.idSlot]);
    if (text === undefined) continue;
    sites += 1;
    const expected = drawableChars(text);
    // Full-string layout without the page cap: the render layer retains every
    // line so a host CAN page through them all.
    const whole = layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: 999 });
    const wholeLines = whole.pages[0].lines;
    assert.deepEqual(
      layoutGlyphs(whole), expected,
      `scene ${sceneId} chunk ${chunkId} op${ins.opcode}: layout preserves the string (no drop/dup/reorder)`,
    );
    // Paged layout must reproduce the same stream at ANY budget (the native
    // page advance walks the line cursor, so the split cannot lose a line).
    const budget = PORT_LINES_PER_PAGE;
    const split = layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: budget });
    assert.deepEqual(
      layoutGlyphs(split), expected,
      `scene ${sceneId} chunk ${chunkId} op${ins.opcode}: paged layout loses nothing between pages`,
    );
    assert.equal(
      split.pages.length, Math.ceil(wholeLines.length / budget),
      `scene ${sceneId} chunk ${chunkId} op${ins.opcode}: page count = ceil(lines/budget)`,
    );
    // The page helper serves every page without dropping a glyph either.
    const viaHelper = splitRoP2Pages(whole, budget);
    assert.equal(viaHelper.length, split.pages.length, 'splitRoP2Pages agrees with the layout page count');
    assert.deepEqual(
      layoutGlyphs({ pages: viaHelper }), expected,
      `scene ${sceneId} chunk ${chunkId} op${ins.opcode}: splitRoP2Pages loses nothing`,
    );
    if (split.pages.length > 1) {
      const page0 = layoutGlyphs({ pages: [split.pages[0]] }).length;
      // A trailing-page-only split (page 0 already carries every glyph; the
      // extra page is all blank `;` lines) is not a content split.
      if (page0 < expected.length) {
        multi.push({
          sceneId, chunkId, op: ins.opcode, textId: ins.operands[spec.idSlot],
          pages: split.pages.length, budget, page0Chars: page0, totalChars: expected.length,
        });
      }
    }
  }
  assert.equal(sites, 10173, 'every text site was audited');
  // Multi-page strings exist and pages beyond 0 hold real text.
  // 47 -> 82 when the wrap was corrected from 218 to the native lcdW-0x28 (200).
  // Narrower lines wrap more, so more strings exceed the 3-line box. A move back
  // to 47 would mean the wrap regressed to 218.
  assert.equal(multi.length, 82, 'corpus multi-page text sites that lose glyphs on a page-0-only draw (3-line standard box)');
  assert.ok(multi.every((m) => m.page0Chars < m.totalChars), 'every multi-page string loses text if only page 0 is drawn');
  assert.deepEqual(
    [...new Set(multi.map((m) => m.op))].sort((a, b) => a - b),
    [38, 39, 43, 45],
    'content-splitting ops at the 3-line standard box',
  );
  // Every standard-box (37/38/39/41/42/43) string that exceeds the port's
  // 3-line page loses its tail on a page-0-only draw. These are the sites
  // where the port's own box constant already requires a page turn.
  const stdOver3 = ops.filter(({ ins, byId }) => {
    const t = byId.get(ins.operands[TEXT_OPS[ins.opcode].idSlot]);
    return t !== undefined && [37, 38, 39, 41, 42, 43].includes(ins.opcode)
      && layoutRoP2Text(t, { width: DIALOGUE_WIDTH, maxLines: 999 }).pages[0].lines.length > 3;
  });
  assert.equal(stdOver3.length, 63, 'standard-box strings longer than the 3-line port box (was 28 at the wrong 218 wrap)');
  for (const { sceneId, chunkId, ins, byId } of stdOver3) {
    const t = byId.get(ins.operands[TEXT_OPS[ins.opcode].idSlot]);
    const expected = drawableChars(t);
    const split = layoutRoP2Text(t, { width: DIALOGUE_WIDTH, maxLines: PORT_LINES_PER_PAGE });
    assert.ok(split.pages.length > 1, `scene ${sceneId} chunk ${chunkId} op${ins.opcode}: more than one page`);
    const page0 = layoutGlyphs({ pages: [split.pages[0]] }).length;
    assert.ok(page0 <= expected.length, `scene ${sceneId} chunk ${chunkId} op${ins.opcode}: page 0 cannot exceed the whole`);
    assert.deepEqual(
      layoutGlyphs(split), expected,
      `scene ${sceneId} chunk ${chunkId} op${ins.opcode}: both pages together reproduce the string`,
    );
  }
});

test('rop2 dialogue page model: every page is served and the last page closes the box', { skip: !MAPS }, () => {
  const maps = JSON.parse(fs.readFileSync(MAPS, 'utf8'));
  const scene = maps.scenes.find((s) => s.id === 0);
  const text = scene.strings.entries.find((e) => e.id === 135).text; // 11 lines
  const layout = layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: PORT_LINES_PER_PAGE });
  assert.ok(layout.pages.length > 1, 'scene 0 text 135 is multi-page');
  const seen = [];
  for (let i = 0; i < layout.pages.length; i++) {
    const view = rope2DialoguePage(layout, i);
    assert.equal(view.pageCount, layout.pages.length);
    assert.equal(view.hasMore, i < layout.pages.length - 1);
    assert.equal(view.pageIndex, i);
    seen.push(layoutGlyphs({ pages: [view.page] }).join(''));
  }
  assert.deepEqual(seen.join(''), drawableChars(text).join(''), 'paging through every view reproduces the string exactly once');
  assert.equal(rope2DialoguePage(layout, 999).hasMore, false, 'page index clamps to the last page');
  assert.equal(rope2DialoguePage(layout, 0).hasMore, true, 'page 0 reports more pages (the port must not close here)');
  assert.equal(rope2DialoguePage(null), null, 'no layout -> null (a textMissing diagnostic, never an empty draw)');
});

// ---------------------------------------------------------------------------
// B. Glyph read-back over the characters the corpus text ops use
// ---------------------------------------------------------------------------

test('rop2 glyph read-back: every character in the 10,173 text ops has an in-window glyph (no missing/blank)', { skip: !MAPS || !STAGED }, () => {
  const payload = JSON.parse(fs.readFileSync(PAYLOAD, 'utf8'));
  assert.ok(isRoP2GlyphPayload(payload), 'served atlas has the RoP2 payload shape');
  const font = createBitmapFont(payload);

  const maps = JSON.parse(fs.readFileSync(MAPS, 'utf8'));
  const ops = walkTextOps(maps);
  const used = new Map();
  for (const { ins, byId } of ops) {
    const text = byId.get(ins.operands[TEXT_OPS[ins.opcode].idSlot]);
    if (text === undefined) continue;
    for (const tok of tokenizeRoP2(text)) {
      if (tok.type !== 'glyph') continue;
      const ch = tok.char;
      if (ch.codePointAt(0) < 32) continue;
      used.set(ch, (used.get(ch) ?? 0) + 1);
    }
  }
  assert.ok(used.size > 1000, `corpus uses a wide character set (got ${used.size})`);

  const missing = [];
  const blank = [];
  const stray = [];
  for (const ch of used.keys()) {
    const g = font.glyphForChar(ch);
    if (g.kind === 'missing') { missing.push(ch); continue; }
    if (g.kind === 'ascii') {
      // Space is a legitimate blank ASCII cell; every other ASCII char must ink.
      if (ch !== ' ' && !hasInkRows(g.rowBytes, ASCII_ROWS, ROPE2_NATIVE_METRICS.asciiExtent)) blank.push(ch);
      continue;
    }
    const b = g.bytes;
    let ink = false;
    for (let r = 0; r < ROPE2_NATIVE_METRICS.koreanRows && !ink; r++) {
      const hi = b[r * 2];
      const lo = b[r * 2 + 1];
      if ((hi | lo) !== 0) ink = true;
      if (lo & 0x1f) { stray.push(ch); break; } // cols 11..15 must be empty
    }
    if (!ink) blank.push(ch);
  }
  assert.equal(missing.length, 0, `no corpus character is a missing glyph (offenders: ${missing.slice(0, 8).join(' ')})`);
  assert.equal(blank.length, 0, `no corpus character draws a blank cell (offenders: ${blank.slice(0, 8).join(' ')})`);
  assert.equal(stray.length, 0, `no corpus glyph spills ink into cols 11..15 (the (right,left) row-order signature) (offenders: ${stray.slice(0, 8).join(' ')})`);
  const asciiCount = [...used.keys()].filter((c) => c.codePointAt(0) < 127).length;
  assert.ok(asciiCount >= 30, `corpus uses ASCII letters/digits (${asciiCount})`);
  assert.ok(used.has(' '), 'space is used and present as an ASCII glyph');
});

/** True when any of `rows` bytes has ink inside columns 0..toCol (MSB-first). */
function hasInkRows(bytes, rows, toCol) {
  const mask = (0xFF << (8 - 1 - toCol)) & 0xFF;
  for (let r = 0; r < rows; r++) if ((bytes[r] & mask) !== 0) return true;
  return false;
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-timer-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-timer-faithful", async () => {
/** Pack-2 TIMER faithfulness — expiry wiring (`initTimeGameOver @0x435ec`) and the
 *  stimer lifecycle (VM chapter clock + select countdown).
 *
 *  READ-ONLY job: pins native words (with addresses) and port behaviour. DEFECT
 *  pins are GREEN by design (documents wrong behaviour so it cannot be
 *  re-discovered); any fix is a DIFF in `.analysis/rop2/timer-faithful.md`,
 *  never an edit (src/ closed).
 *
 *  Native binary: `.analysis/rop2/native/assets/guest/libroomofprey2.arm32`
 *  (VA == file offset). Pinned spot words live in
 *  `tests/fixtures/rop2-timer-faithful/native-at-spot.json`.
 *
 *  Provenance: `.analysis/rop2/spec-port/timer.md` (chapter clock, expiry,
 *  alarm, cond 9, op28/29) + `select.md` (STimer answer clock). PC+8 is applied
 *  to every dispatch below (the addls+4 slot is the DEFAULT, never case 0).
 *
 *  What this suite does NOT own: the timer's on-screen PAINT geometry
 *  (`drawTimer @0x45108` cells/anchors — sibling-owned,
 *  `tests/rop2-render-room-timer.test.js`); the save-codec bytes
 *  (`tests/rop2-save-faithful.test.js`); the menu-leave pause geometry
 *  (`tests/menu-skip-faithful.test.js`, which pins the `@0x44ec4 mov r0,#1`
 *  call-site word — cited here, not re-pinned).
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const FIXTURE = JSON.parse(fs.readFileSync(
  path.join(HERE, 'fixtures', 'rop2-timer-faithful', 'native-at-spot.json'), 'utf8'));
const NATIVE_LIB = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.readFileSync(NATIVE_LIB);
const u32 = (va) => BIN.readUInt32LE(va);
const hx = (n) => `0x${n.toString(16).padStart(8, '0')}`;
const ROP2_HOST_SRC = {
  frameLoop: fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'host', 'frame-loop.js'), 'utf8'),
  minigames: fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'host', 'minigames.js'), 'utf8'),
};

/**
 * Extract one function declaration's exact source from a modular host lane.
 * @param {string} src
 * @param {string} name
 * @returns {string | null}
 */
function readHostFunction(src, name) {
  const start = src.search(new RegExp(`(?:async )?function ${name}\\(`));
  if (start < 0) return null;
  const braceStart = src.indexOf('{', src.indexOf(')', start));
  let depth = 1;
  let i = braceStart + 1;
  while (depth > 0 && i < src.length) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') depth -= 1;
    i += 1;
  }
  return src.slice(start, i);
}

function freshRoP2() {
  return new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
}

/** Drive one function opcode through the real execute() (entry/ins shape). */
function runOp(session, op, operands) {
  return session.execute({ id: 0, pc: 0 }, { opcode: op, operands: [...operands], offset: 0 });
}

function cond9(session, minutes, mode) {
  return session.evaluateCondition(
    { code: 9, operands: Uint8Array.from([minutes & 0xff, mode & 0xff]), offset: 0 }, 0);
}

/* ================= native spot words (fixture vs binary) ================= */

test('fixture spot words match the shipped guest binary', () => {
  for (const [vaHex, words] of Object.entries(FIXTURE.words)) {
    const va = parseInt(vaHex, 16);
    words.forEach((want, i) => {
      assert.equal(hx(u32(va + 4 * i)), want, `native ${vaHex}+${4 * i} (fixture pin)`);
    });
  }
});

test('PC+8 applied: onFunctions dispatch @0x3e9e8 -> base 0x3e9f0, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x3e9e4)), '0xe350004d', 'cmp r0,#0x4d @0x3e9e4 (77 func opcodes)');
  assert.equal(hx(u32(0x3e9e8)), '0x908ff100', 'addls pc,pc,r0,lsl#2 @0x3e9e8 reads PC=0x3e9f0');
  assert.equal(hx(u32(0x3e9ec)), '0xea000056', 'b default @0x3e9ec (the +4 slot, never op 0)');
  assert.equal(0x3e9e8 + 8, 0x3e9f0, 'table base == addls address + 8');
});

test('PC+8 applied: onConditions dispatch @0x3f1d0 -> base 0x3f1d8, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x3f1cc)), '0xe350000f', 'cmp r0,#0xf @0x3f1cc (16 cond codes)');
  assert.equal(hx(u32(0x3f1d0)), '0x908ff100', 'addls pc,pc,r0,lsl#2 @0x3f1d0 reads PC=0x3f1d8');
  assert.equal(hx(u32(0x3f1d4)), '0xea00001d', 'b default @0x3f1d4 (the +4 slot, never code 0)');
  assert.equal(0x3f1d0 + 8, 0x3f1d8, 'table base == addls address + 8');
});

test('native expiry tail: bit 44 + TimerOff + checkAndDoEvent(-1, 13)', () => {
  assert.equal(hx(u32(0x457d4)), '0xe3a0002c', 'mov r0,#0x2c @0x457d4 (event BIT 44, not pack-1 110)');
  assert.equal(hx(u32(0x457d8)), '0xe3a01001', 'mov r1,#1 @0x457d8 (set, then TimerOff)');
  assert.equal(hx(u32(0x457e4)), '0xe3e00000', 'mvn r0,#0 @0x457e4 (trigger -1/255, entry)');
  assert.equal(hx(u32(0x457e8)), '0xe3a0100d', 'mov r1,#0xd @0x457e8 (condition chunk 13, not pack-1 11)');
});

test('native expiry compare is limit-vs-elapsed (64-bit), alarm is room-path-only', () => {
  assert.equal(hx(u32(0x457c0)), '0xe5943014', 'ldr limit-hi @0x457c0 (expiry compares LIMIT, not remain)');
  assert.equal(hx(u32(0x45824)), '0xe5943010', 'ldr limit-lo @0x45824 (full 64-bit compare)');
  assert.equal(hx(u32(0x45744)), '0xe15a0005', 'cmp sl,r5 @0x45744 (alarm runs only when drawTimer arg == 0)');
  assert.equal(hx(u32(0x45790)), '0xe3e05000', 'mvn r5,#0 @0x45790 (alarm disarm -1)');
  assert.equal(hx(u32(0x45794)), '0xe3a00001', 'mov r0,#1 @0x45794 (TimerPause(1) on alarm fire)');
});

test('native freeGameOver gate: ids 3..9 take the time-reset path @0x43758', () => {
  assert.equal(hx(u32(0x43758)), '0xe5d3345e', 'ldrb em+0x45e @0x43758 (gameover id byte)');
  assert.equal(hx(u32(0x4375c)), '0xe1a03c03', 'sub r3,#3 @0x4375c');
  assert.equal(hx(u32(0x43760)), '0xe1a03c43', 'cmp r3,#6 @0x43760 (ids 3..9 => initTimeGameOver + map 15)');
});

test('native initTimeGameOver prologue @0x435ec (map-slot wipe starts at 7)', () => {
  assert.equal(hx(u32(0x435ec)), '0xe92d4070', 'push @0x435ec (initTimeGameOver entry)');
  assert.equal(hx(u32(0x435f0)), '0xe3a06007', 'mov r6,#7 @0x435f0 (first wipe slot 7)');
  assert.equal(hx(u32(0x435f4)), '0xe3a05807', 'mov r5,#7 @0x435f4');
});

test('native stimer/chapter routine prologues (census names pinned to words)', () => {
  assert.equal(hx(u32(0x396dc)), '0xe59f2034', 'STimerInit @0x396dc entry');
  assert.equal(hx(u32(0x3a378)), '0xe59f3030', 'STimerOff @0x3a378 entry');
  assert.equal(hx(u32(0x3a484)), '0xe92d41f0', 'STimerOn @0x3a484 entry');
  assert.equal(hx(u32(0x39740)), '0xe59f3030', 'getSTimerLimit @0x39740 entry');
  assert.equal(hx(u32(0x3a4e4)), '0xe3510000', 'loadSTimer @0x3a4e4 (cmp r1,#0: DEAD, zero call sites)');
  assert.equal(hx(u32(0x3d484)), '0xe92d4ff0', 'drawSTimer @0x3d484 entry');
  assert.equal(hx(u32(0x430c0)), '0xe92d40d0', 'GameFrame_TimerPause @0x430c0 entry');
  assert.equal(hx(u32(0x42f98)), '0xe92d41f0', 'GameFrame_PlaytimePause @0x42f98 entry');
  assert.equal(hx(u32(0x3a25c)), '0xe59f3084', 'STimerPause @0x3a25c entry');
  assert.equal(hx(u32(0x43174)), '0xe92d41f0', 'GameFrame_TimerOn @0x43174 entry');
  assert.equal(hx(u32(0x431cc)), '0xe3510000', 'GameFrame_loadTimer @0x431cc (remaining<=0 leaves it off)');
  assert.equal(hx(u32(0x45108)), '0xe92d4ff0', 'GameFrame_drawTimer @0x45108 entry');
  assert.equal(hx(u32(0x45948)), '0xe3a00000', 'GameFrame_Process resume edge @0x45948 (TimerPause(0))');
});

/* ================= pack descriptor (never pack-1 constants) ================= */

test('ROP2_PACK.timer carries the pack-2 expiry constants', () => {
  assert.deepEqual({ ...ROP2_PACK.timer }, {
    msPerUnit: 60000,
    expiryEventBit: 44, // mov r0,#0x2c @0x457d4 (pack 1: 110)
    expiryChunk: 13, // mov r1,#0xd @0x457e8 (pack 1: 11)
    expiryTrigger: 255, // mvn r0,#0 @0x457e4
    tickMs: 50,
    timeResetGameOverIds: [3, 4, 5, 6, 7, 8, 9], // cmp #6 @0x43760
    timeResetMap: 15, // _mapToLoad := 15 @0x43778
  });
});

/* ================= op28 chapter-timer arm ================= */

test('op28[minutes>0] arms limitMs = minutes*60000, running, HUD loaded', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]); // scene 24 fn#0 tail: 10-minute chapter timer
  assert.equal(s.game.timer2.limitMs, 600000, 'mov r3,#0xea00; add #0x60; mul @0x3b134');
  assert.equal(s.game.timer2.elapsedMs, 0);
  assert.equal(s.game.timer2.paused, false, 'TimerOn tail TimerPause(0) @0x431a0');
  assert.equal(s.game.timer2.loaded, true);
  assert.equal(s.game.param1, 10, 'strb _eventManager+0xe BEFORE the branch @0x3b0d8');
  const fx = s.effects.at(-1);
  assert.equal(fx.type, 'timer');
  assert.equal(fx.running, true);
});

test('op28[0] on a fresh session is a TimerOff NO-OP (G+0x44 guard @0x4322c)', () => {
  const s = freshRoP2();
  runOp(s, 28, [0]);
  assert.equal(s.game.timer2.limitMs, 0);
  assert.equal(s.game.timer2.loaded, false, 'nothing was ever loaded: native early-return');
  assert.equal(s.effects.at(-1).timerNoop, true, 'port emits param1-only, no timer effect');
});

test('op28[<=0] after TimerOn clears the clock AND both alarm bytes', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]); // arm the tick alarm first
  runOp(s, 28, [0]);
  assert.equal(s.game.timer2.limitMs, 0);
  assert.equal(s.game.timer2.loaded, false);
  assert.equal(s.game.timer2.tickAlarmMinutes, -1, 'TimerOff disarms @0x4324c-0x43260');
  assert.equal(s.game.timer2.tickAlarmEventId, -1);
});

/* ================= op29 tick alarm (unconditional write) ================= */

test('op29 writes both alarm bytes even with the timer off', () => {
  const s = freshRoP2();
  runOp(s, 29, [8, 18]); // scene 24: 8-minute warning on chunk 18
  assert.equal(s.game.timer2.tickAlarmMinutes, 8, '_iTimerTickTime @0xa132c');
  assert.equal(s.game.timer2.tickAlarmEventId, 18, '_iTimerTickEvtNum @0xa133c');
  assert.equal(s.game.timer2.limitMs, 0, 'no gating on whether the timer runs @0x3ef08');
});

/* ================= cond 9 (two s8 bytes, off-guard, mode 0) ================= */

test('cond 9 with the timer off is FALSE without reading remain (@0x3f234-0x3f250)', () => {
  const s = freshRoP2();
  for (const minutes of [1, 3, 8]) assert.equal(cond9(s, minutes, 0), false);
});

test('cond 9 mode 0 is remain < minutes*60000 (strict, unclamped)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]); // limit 600000
  assert.equal(cond9(s, 8, 0), false, 'remain 600000 !< 480000');
  s.game.timer2.elapsedMs = 120001; // remain 479999
  assert.equal(cond9(s, 8, 0), true, 'remain 479999 < 480000 (alarm edge)');
  s.game.timer2.elapsedMs = 420001; // remain 179999
  assert.equal(cond9(s, 3, 0), true);
  s.game.timer2.elapsedMs = 420000; // remain 180000
  assert.equal(cond9(s, 3, 0), false, 'strict: equal does NOT pass');
});

test('cond 9 mode != 0 is the exact complement (dead in the corpus, kept)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  s.game.timer2.elapsedMs = 120001;
  assert.equal(cond9(s, 8, 1), false, 'mode!=0 is remain >= threshold @0x3f550');
  assert.equal(cond9(s, 8, 0), true);
});

/* ================= VM game clock: accrue / pause / resume ================= */

test('advanceGameClock accrues only while armed and unpaused; rejects bad deltas', () => {
  const s = freshRoP2();
  assert.equal(s.advanceGameClock(50), null, 'limit 0: no-op @0x430cc');
  runOp(s, 28, [10]);
  s.advanceGameClock(100000);
  assert.equal(s.game.timer2.elapsedMs, 100000);
  s.pauseGameTimer(true);
  assert.equal(s.advanceGameClock(100000), null, 'paused: frozen @0x43070');
  assert.equal(s.game.timer2.elapsedMs, 100000);
  s.pauseGameTimer(false); // GameFrame_Process resume edge @0x45948
  s.advanceGameClock(100000);
  assert.equal(s.game.timer2.elapsedMs, 200000);
  assert.throws(() => s.advanceGameClock(-1), RangeError);
  assert.throws(() => s.advanceGameClock(Number.NaN), RangeError);
});

test('S02-V02: the chapter clock charges a SKIPPED frame\'s real interval (EventMgr_KeyPressed @0x3d378 only sets [em+0x17]; movieSkip never TimerPause\'s; GameFrame_getCurRemainTime @0x43058 subtracts wall time)', () => {
  const s = freshRoP2();
  runOp(s, 28, [20]); // TimerOn 20 min: limit 1200000, unpaused (@0x3b124)
  runOp(s, 29, [8, 17]); // an armed alarm is irrelevant to this frame's charge
  runOp(s, 10, [5]); // EventMgr delay: 5 frames -> wait 'delay'
  assert.equal(s.wait, 'delay');
  assert.equal(s.game.timer2.elapsedMs, 0);
  s.setSkipEvent(true);
  assert.equal(s.skipping, true, 'the # arm set _bSkipEvent @0x3d398');
  s.tick(50); // one admitted 50 ms scheduled frame while skipping
  assert.equal(s.game.timer2.elapsedMs, 50, 'the skipped frame loses its real interval on the chapter clock');
  assert.equal(s.game.playTimeMs, 50, 'PlaytimePause @0x42f98 keeps running too');
  // A synthetic helper tick carries no wall time and must stay neutral.
  const eased = s.game.timer2.elapsedMs;
  s.tick(0);
  assert.equal(s.game.timer2.elapsedMs, eased, 'tick(0) charges nothing (helper skip drive)');
  // Paused frames never charge, skipped or not (the 18 TimerPause callers).
  s.setSkipEvent(true);
  s.pauseGameTimer(true);
  const frozen = s.game.timer2.elapsedMs;
  s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, frozen, 'a pause owner still freezes the clock');
});

test('pauseGameTimer is idempotent and dead while the timer is off (@0x430cc/@0x430dc)', () => {
  const s = freshRoP2();
  assert.equal(s.pauseGameTimer(true), false);
  runOp(s, 28, [10]);
  assert.equal(s.pauseGameTimer(true), true);
  assert.equal(s.pauseGameTimer(true), false, 'flag already held');
});

/* ================= pollTimer: alarm once, then expiry ================= */

test('pollTimer(0): alarm fires exactly once, pauses, dispatches its chunk', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  const fired = s.advanceGameClock(121000, 0); // remain 479000 <= 480000
  assert.equal(fired, 'alarm');
  assert.equal(s.game.timer2.tickAlarmMinutes, -1, 'disarmed @0x45790');
  assert.equal(s.game.timer2.tickAlarmEventId, -1, '@0x457bc');
  assert.equal(s.game.timer2.paused, true, 'TimerPause(1) @0x45794');
  assert.equal(s.effects.at(-1).type, 'timerAlarm');
  assert.equal(s.pollTimer(0), null, 'no second firing');
});

test('pollTimer(1) suppresses the alarm but keeps expiry live (MiniGame_Render)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  assert.equal(s.advanceGameClock(121000, 1), null, 'arg != 0: alarm block skipped @0x45744');
  assert.equal(s.game.timer2.tickAlarmMinutes, 8, 'still armed');
  assert.equal(s.game.timer2.paused, false);
});

test('pollTimer expiry: bit 44 := 1, TimerOff, chunk 13 with trigger 255', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  assert.equal(s.advanceGameClock(121000, 0), 'alarm', 'remain 479000 trips the 8-min alarm first');
  s.pauseGameTimer(false); // GameFrame_Process resume edge @0x45948
  const fired = s.advanceGameClock(479000, 0); // elapsed reaches the limit
  assert.equal(fired, 'expiry');
  assert.equal(getSwitchEvent(s.game, 44), 1, 'setSwitchEvent(0x2c, 1) @0x457d4');
  assert.equal(s.game.timer2.limitMs, 0, 'TimerOff @0x457e0');
  assert.equal(s.game.timer2.loaded, false);
  assert.equal(s.game.timer2.tickAlarmMinutes, -1);
  const fx = s.effects.find((e) => e.type === 'timerExpiry');
  assert.equal(fx.eventBit, 44);
  // No corpus map is loaded here, so the chunk-13 dispatch misses honestly —
  // the bit + TimerOff still happened (native order: write, off, then dispatch).
  assert.equal(s.funcQueue.length, 0, 'no chunk ran (no maps loaded)');
  assert.equal(s.wait, null);
});

test('alarm + expiry can fire in one poll (entry-sampled elapsed)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  assert.equal(s.advanceGameClock(600000, 0), 'alarm+expiry');
  assert.equal(getSwitchEvent(s.game, 44), 1);
});

test('fireTimerExpiry: busy throws, pre-zero throws, sampled-zero fires', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  s.wait = 'dialogue';
  assert.throws(() => s.fireTimerExpiry(), /event busy/, 'drawTimer never runs under EventMgr');
  s.wait = null;
  assert.throws(() => s.fireTimerExpiry(), /has not reached zero/, 'pack-1 gate fixed for pack 2');
  // The exact sampled-zero state pollTimer would hand over (paused is fine:
  // fireTimerExpiry checks the samples, not the flag).
  s.game.timer2.elapsedMs = 600000;
  s.game.timer2.paused = true;
  s.fireTimerExpiry();
  assert.equal(getSwitchEvent(s.game, 44), 1);
  assert.equal(s.game.timer2.limitMs, 0);
});

/* ================= initTimeGameOver @0x435ec ================= */

test('time-reset wipe: npc/door banks, event-bit ranges, items 16..51, TimerOff', () => {
  const s = freshRoP2();
  // setSwitchNpc(row, 0, m=7..15) @0x435f0-0x43638 addresses the folded
  // BACKDROP slot (getMapSwitchNpc @0x40448), not a scene id: backdrops 7
  // and 15 are in the wiped range, backdrops 3 and 6 are not. [round-2
  // item 3] The live store is the raw `_switchNPC` bank (row = slot*20+i).
  for (let i = 0; i < 0x14; i += 1) {
    setSwitchNpcRow(s.game, 7 * 20 + i, 1);
    setSwitchNpcRow(s.game, 15 * 20 + i, 2);
    setSwitchNpcRow(s.game, 3 * 20 + i, 1);
  }
  setSwitchNpcRow(s.game, 6 * 20, 1);
  for (let i = 0; i <= 9; i += 1) setSwitchDoor(s.game, 70 + i, 1); // map-7 door bits
  for (const bit of [44, 51, 64, 65, 88, 185, 186]) setSwitchEvent(s.game, bit, 1);
  s.game.itemSlots = [1, 15, 16, 20, 50, 51, 52];
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  s._applyRoP2TimeGameOverReset(); // GameFrame_initTimeGameOver @0x435ec
  const rows = (slot) => Array.from({ length: 0x14 }, (_, i) => getSwitchNpcRow(s.game, slot * 20 + i));
  assert.ok(rows(7).every((v) => v === 0), 'npc[0..0x13] cleared, backdrop slot 7');
  assert.ok(rows(15).every((v) => v === 0), 'npc[0..0x13] cleared, backdrop slot 15');
  assert.ok(rows(3).every((v) => v === 1), 'backdrop 3: outside the wiped slots');
  assert.equal(getSwitchNpcRow(s.game, 6 * 20), 1, 'backdrop 6 untouched');
  for (const bit of [88, 185, 51, 64]) assert.equal(getSwitchEvent(s.game, bit), 0, `event bit ${bit} cleared`);
  assert.equal(getSwitchEvent(s.game, 65), 1, 'bit 65 outside 51..64 survives');
  assert.equal(getSwitchEvent(s.game, 186), 1, 'bit 186 outside 88..185 survives');
  assert.equal(getSwitchEvent(s.game, 44), 1, 'expiry bit 44 NOT in either range: write-only, survives');
  // @0x436e0-0x43704: Item_removeItemIndex(51) .. (16) — r0 carries the
  // pre-decrement r4, the loop exits once r4 reaches 15.
  assert.deepEqual(s.game.itemSlots, [1, 15, 52], 'item types 16..51 removed; 15 and 52 survive');
  assert.equal(s.game.timer2.limitMs, 0, 'TimerOff tail @0x4370c');
  assert.equal(s.game.timer2.tickAlarmMinutes, -1);
});

test('only gameover ids 3..9 take the time-reset path (map 15 re-entry)', () => {
  assert.deepEqual(ROP2_PACK.timer.timeResetGameOverIds, [3, 4, 5, 6, 7, 8, 9]);
  assert.equal(ROP2_PACK.timer.timeResetMap, 15, '_mapToLoad := 15 @0x43778 + loader 4');
});

/* ================= STimer: select answer clock ================= */

test('op64/65 untimed (operand 0) never ticks: limit -1000 (@0x3c6d0)', () => {
  const s = freshRoP2();
  runOp(s, 64, [0, 0, 1, 2, 3, 40, 41, 42]);
  assert.equal(s.select.timerLimitMs, -1000);
  assert.equal(s.select.timerTotalSec, 0);
  assert.equal(s.advanceGameTime(999999), null);
  assert.equal(s.select, s.select, 'no commit, popup still owns input');
});

test('op64 timed (15 s) commits the cursor row exactly like the OK key (@0x3d728)', () => {
  const s = freshRoP2();
  runOp(s, 64, [15, 0, 1, 2, 3, 40, 41, 42]); // corpus: all 25 timed selects are 15 s
  assert.equal(s.select.timerLimitMs, 15000, 'mul r0,r2,#0x3e8 @0x3c80c');
  assert.equal(s.advanceGameTime(14000), null, 'display still shows 1 s');
  assert.equal(s.advanceGameTime(1), 'timeout', '14001 ms commits (modulo display rule)');
  assert.equal(getSwitchSelect(s.game, 40), 1, 'selectIds[cursor=0] := 1, same as KeyPressed @0x3d3b4');
  assert.equal(s.select.closePhase, 2, 'timeout starts the fade at phase 2');
  assert.equal(s.effects.at(-1).type, 'selectTimeout');
});

test('select countdown freezes under menu pause and skip (@0x3d334/@0x3fb6c)', () => {
  const s = freshRoP2();
  runOp(s, 64, [15, 0, 1, 2, 3, 40, 41, 42]);
  assert.equal(s.setSelectTimerPaused(true), true);
  s.advanceGameTime(60000);
  assert.equal(s.select.timerElapsedMs, 0, 'STimerPause(1): no accrual');
  assert.equal(s.setSelectTimerPaused(false), true);
  s.advanceGameTime(1000);
  assert.equal(s.select.timerElapsedMs, 1000);
  s.skipping = true;
  s.advanceGameTime(60000);
  assert.equal(s.select.timerElapsedMs, 1000, 'skip flag: frame returns before drawSTimer');
  s.skipping = false;
});

test('select close drops the whole countdown (closeEvtPopup -1 contract @0x39780)', () => {
  const s = freshRoP2();
  runOp(s, 64, [15, 0, 1, 2, 3, 40, 41, 42]);
  const id = s.select.id;
  s.beginSelectConfirm(0, id);
  s.finishSelectResume(id);
  assert.equal(s.select, null, 'no STimer state outlives the popup');
  assert.equal(s.wait, null);
});

test('select countdown is not persistable: loadSTimer is DEAD (@0x3a4e4, zero call sites)', () => {
  const s = freshRoP2();
  assert.equal(typeof s.loadSTimer, 'undefined', 'port correctly omits the dead routine');
  assert.equal(s.game.select, undefined, 'countdown lives on the session, never in the saved game state');
  runOp(s, 64, [15, 0, 1, 2, 3, 40, 41, 42]);
  assert.equal(s.game.select, undefined, 'still session-only while live');
});

/* ================= FIXED: chapter clock runs mid-minigame (was frozen) ================= */

test('FIXED: mode-1 frame resumes the op20 load-pause and accrues with the alarm off (@0x68790-0x687a8)', () => {
  // Native MiniGame_Render @0x68620 tail: past the @0x6878c popup gate
  // (in-play, ctx[+4]==-1 — the host only drives mode 1 for the PLAY popup),
  // @0x68790 getTimerPause / @0x68798 bne @0x687f0 lifts a paused chapter
  // clock with TimerPause(0), then @0x687f8 falls through to @0x6879c
  // `mov r0,#1` + @0x687a8 `b drawTimer` — resume AND poll in the SAME frame
  // (verified against the shipped words: @0x687f8 `b` lands back on the
  // drawTimer(1) tail). Alarm suppressed (arg 1 skips the @0x45744 block),
  // expiry live.
  // MOVE-BACK MEANS: if mode 1 ever stops resuming before accruing, timed
  // chapters grant free time for the whole minigame again and a mid-minigame
  // expiry never converts — restore the pauseGameTimer(false) resume edge in
  // advanceGameClock.
  // DGI-003: the resume frame itself accrues ~0 — TimerPause(0) only stamps
  // wall time (@0x430f4 bl MC_knlCurrentTime / @0x430f8 strd start+0x18);
  // the NEXT frame accrues (the old `elapsedMs, 50` pin charged the stamp).
  const s = freshRoP2();
  runOp(s, 28, [3]); // scene 109/115/126 tail: 3-minute chapter timer
  runOp(s, 29, [3, 18]); // tick alarm AT the limit line: the room path would fire at once
  runOp(s, 20, [0, 0]); // parse frame @0x3ec94 parks op20; next tickEvent @0x3fa6c runs MiniGame_LoadMiniGame
  assert.equal(s.wait, 'yield');
  s.tick(0);
  assert.equal(s.wait, 'minigame');
  assert.equal(s.game.timer2.paused, true, 'load pause latched');
  assert.equal(s.advanceGameClock(50, 1), null, 'resume frame: unpause + poll, accrue ~0');
  assert.equal(s.game.timer2.paused, false, 'RESUMED @0x687f0');
  assert.equal(s.game.timer2.elapsedMs, 0, 'TimerPause(0) stamps wall time (@0x430f4/@0x430f8); nothing accrues');
  assert.equal(s.advanceGameClock(50, 1), null, 'next frame accrues, yet no alarm on arg 1');
  assert.equal(s.game.timer2.elapsedMs, 50, 'accrued on the running frame');
  assert.equal(s.game.timer2.tickAlarmMinutes, 3, 'alarm bytes untouched @0x45744 (arg != 0)');
  assert.equal(s.game.timer2.tickAlarmEventId, 18);
});

test('FIXED: in-minigame expiry converts immediately — bit 44 + TimerOff + chunk 13 / trigger 255 (@0x457d4-0x457f4)', () => {
  // drawTimer(1) keeps the @0x457c0 expiry block live, and the tail
  // (`mov r0,#0x2c @0x457d4` bit 44 := 1, TimerOff, `mvn r0,#0 @0x457e4` +
  // `mov r1,#0xd @0x457e8` checkAndDoEvent(-1, 13)) runs MID-minigame — the
  // run converts the same frame, never on minigame exit.
  // Synthetic scene: 14 condition chunks so id 13 is accepted; chunk 13 is a
  // bare func-ref byte (native shape, cf. scene 24 `28`->fn40) to an empty
  // func 0 — the dispatch (trigger 255 on chunk 13) is what is pinned here,
  // not the func body.
  const chunks = [];
  for (let id = 0; id < 14; id += 1) {
    chunks.push({ id, hex: id === 13 ? '00' : (id === 0 ? '' : 'ff00') });
  }
  const s = new RoP2GameSession({
    maps: [{
      id: 900, sceneId: 900, roomId: 0, imageId: 0, doors: [], sprites: [],
      conditions: { count: 14, chunks },
      functions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      strings: { entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  s.loadMap(900);
  runOp(s, 28, [1]); // 60000 ms chapter timer
  runOp(s, 20, [0, 0]); // parse frame @0x3ec94 -> next tickEvent @0x3fa6c latches load pause @0x67cf0/0x67cf4
  assert.equal(s.wait, 'yield');
  s.tick(0);
  assert.equal(s.wait, 'minigame');
  assert.equal(s.game.timer2.paused, true);
  // DGI-003: the first mode-1 call is the resume edge (unpause + poll,
  // accrue ~0); the running frame past the limit converts.
  assert.equal(s.advanceGameClock(60000, 1), null, 'resume edge: stamps wall time, fires nothing');
  assert.equal(s.game.timer2.elapsedMs, 0);
  const fired = s.advanceGameClock(60000, 1); // one in-play frame past N
  assert.equal(fired, 'expiry');
  assert.equal(getSwitchEvent(s.game, 44), 1, 'setSwitchEvent(0x2c, 1) @0x457d4');
  assert.equal(s.game.timer2.limitMs, 0, 'TimerOff @0x457e0');
  assert.equal(s.game.timer2.loaded, false);
  assert.equal(s.game.timer2.tickAlarmMinutes, -1, 'TimerOff disarms');
  assert.equal(s.game.timer2.tickAlarmEventId, -1);
  const fx = s.effects.find((e) => e.type === 'timerExpiry');
  assert.equal(fx.eventBit, 44);
  assert.equal(s.game.triggerType, 255, 'checkAndDoEvent(-1, 13): trigger 255 @0x457e4');
  assert.equal(s.wait, null, 'minigame handoff killed immediately, not on exit');
  assert.equal(s.pendingRequest, null);
  assert.ok(s.effects.some((e) => e.type === 'minigameAbort' && e.via === 'timerExpiry'),
    'parked op20 handoff discarded like EventMgr_initTemp');
  assert.ok(!s.effects.some((e) => e.type === 'timerAlarm'), 'no alarm on the arg-1 path');
});

test('menu pause still freezes the chapter clock on the mode-0 path (@0x44ec4)', () => {
  // GameMenu_Process @0x45988 is `bx lr`: nothing lifts the menu pause, so
  // mode-0 frames must neither resume nor accrue until the close edge
  // (GameFrame_Process @0x45948) runs. Guards the fix above: only mode 1
  // carries the MiniGame_Render resume edge.
  const s = freshRoP2();
  runOp(s, 28, [3]);
  s.pauseGameTimer(true); // menu open: TimerPause(1) @0x44ec4
  assert.equal(s.advanceGameClock(50, 0), null);
  assert.equal(s.game.timer2.elapsedMs, 0, 'frozen under the menu');
  assert.equal(s.pollTimer(0), null);
  assert.equal(s.game.timer2.paused, true, 'menu pause stands: mode 0 never resumes');
  s.pauseGameTimer(false); // menu close: GameFrame_Process resume edge @0x45948
  assert.equal(s.advanceGameClock(50, 0), null);
  assert.equal(s.game.timer2.elapsedMs, 50, 'accrues again after close');
});

/* ================= display coupling (logic side only) ================= */

test('display coupling: snapshot remainingMs is derived, never baked (DEVICE-DERIVED)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  const before = s.snapshot().timer2.remainingMs;
  s.advanceGameClock(4250, 0);
  const after = s.snapshot().timer2.remainingMs;
  assert.equal(before, 600000);
  assert.equal(after, 600000 - 4250, 'remainingMs = limitMs - elapsedMs, recomputed per frame');
  // The paint reads this number through roP2TimerReadout (SIBLING-OWNED
  // geometry — asserted in tests/rop2-render-room-timer.test.js, not here):
  assert.equal(roP2TimerReadout(after).minutes, 9);
  assert.deepEqual(
    [roP2TimerReadout(after).seconds, roP2TimerReadout(after).centis], [55, 75]);
});

test('display coupling: remain <= 0 draws zeros for the one expiry frame (@0x45254)', () => {
  assert.deepEqual(
    [roP2TimerReadout(0).minutes, roP2TimerReadout(0).seconds, roP2TimerReadout(0).centis],
    [0, 0, 0], 'forced-zero path (sibling pins the cell geometry)');
});

test('value classes: script operands IMMEDIATE, banks CONSTANT-RAM, remain DEVICE-DERIVED', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  assert.equal(ROP2_PACK.timer.msPerUnit, 60000, 'IMMEDIATE: mul constant @0x3b134/@0x451cc');
  assert.equal(s.game.timer2.tickAlarmMinutes, 8, 'CONSTANT-RAM: alarm bytes hold until fired');
  s.advanceGameClock(1000, 0);
  assert.equal(s.game.timer2.tickAlarmMinutes, 8, 'unrelated ticks never touch the alarm');
  assert.equal(s.snapshot().timer2.remainingMs, 599000, 'DEVICE-DERIVED: recomputed from VM game time');
});

/* ================= phone-case blindness ================= */

/* ================= ME-2: tick alarm is STRICT (threshold > remain) ================= */

test('ME-2: alarm does NOT fire at remain == threshold; the next below-threshold poll fires it', () => {
  // Native GameFrame_drawTimer @0x45774-0x45788: 64-bit threshold-vs-remain
  // compare — `cmp r3,ip; bgt fire; bne skip` (high) then `cmp r2,lr; bls
  // skip` @0x45784/0x45788 (low): fires iff threshold > remain, STRICTLY.
  // Scene 24 op28[10]+op29[8,18]: 2400x50 ms reaches remain == 480000
  // exactly; the original waits one more poll, the port used to fire early.
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  s.game.timer2.elapsedMs = 119950; // remain 480050
  assert.equal(s.advanceGameClock(50, 0), null, 'remain == 480000 exactly: stays armed');
  assert.equal(s.game.timer2.tickAlarmMinutes, 8, 'still armed at equality');
  assert.equal(s.game.timer2.paused, false, 'no TimerPause(1) at equality');
  assert.equal(s.advanceGameClock(50, 0), 'alarm', 'remain 479950 < 480000: fires one poll later');
  assert.equal(s.game.timer2.tickAlarmMinutes, -1, 'disarmed @0x45790');
  assert.equal(s.game.timer2.paused, true, 'TimerPause(1) @0x45794');
});

test('ME-2: direct pollTimer at equality never fires (poll-level pin)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  s.game.timer2.elapsedMs = 120000; // remain == 480000 exactly
  assert.equal(s.pollTimer(0), null, 'bls @0x45788 skips at equality');
  assert.equal(s.game.timer2.tickAlarmMinutes, 8, 'still armed');
  s.game.timer2.elapsedMs = 120001; // remain 479999
  assert.equal(s.pollTimer(0), 'alarm');
});

/* ================= ME-3: expiry arms the one-frame zero paint ================= */

test('ME-3: the expiring poll arms takeTimerExpiryPaint with the entry-sampled remain (<= 0)', () => {
  // Native draws the digits BEFORE the @0x457c0 expiry tail in the same
  // drawTimer call (remain clamped at @0x45254 movlt): one 00:00:00 frame,
  // then TimerOff + chunk 13. The port unloads synchronously, so the poll
  // leaves its entry sample behind for the next overlay pass, exactly once.
  const s = freshRoP2();
  assert.equal(s.takeTimerExpiryPaint(), null, 'nothing pending on a fresh session');
  runOp(s, 28, [10]);
  s.game.timer2.elapsedMs = 599950;
  assert.equal(s.advanceGameClock(50, 0), 'expiry');
  const one = s.takeTimerExpiryPaint();
  assert.deepEqual(one, { remainMs: 0 }, 'entry sample: limit - elapsed at the poll');
  assert.deepEqual(
    [roP2TimerReadout(one.remainMs).minutes, roP2TimerReadout(one.remainMs).seconds, roP2TimerReadout(one.remainMs).centis],
    [0, 0, 0], 'the sample paints as 00:00:00');
  assert.equal(s.takeTimerExpiryPaint(), null, 'consumed: exactly one zero frame');
});

test('ME-3: overshoot expiry samples the negative remain (still zeros via the @0x45254 clamp)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  assert.equal(s.advanceGameClock(600100, 0), 'expiry');
  const one = s.takeTimerExpiryPaint();
  assert.equal(one.remainMs, -100, 'entry-sampled remain, unclamped like the native sample');
  assert.deepEqual(
    [roP2TimerReadout(one.remainMs).minutes, roP2TimerReadout(one.remainMs).seconds, roP2TimerReadout(one.remainMs).centis],
    [0, 0, 0]);
  assert.equal(s.takeTimerExpiryPaint(), null, 'exactly once');
});

test('ME-3: a fresh op28 arm supersedes a pending zero paint; the QA seam never arms one', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  s.game.timer2.elapsedMs = 600000;
  assert.equal(s.pollTimer(0), 'expiry');
  assert.notEqual(s.takeTimerExpiryPaint(), null, 'armed by the render-path poll');
  runOp(s, 28, [10]);
  s.game.timer2.elapsedMs = 600000;
  assert.equal(s.pollTimer(0), 'expiry');
  runOp(s, 28, [5]); // re-arm BEFORE any paint consumes the one-shot
  assert.equal(s.takeTimerExpiryPaint(), null, 'the live timer wins over the stale zero');
  // The QA seam is not a render frame: it converts without painting.
  const q = freshRoP2();
  runOp(q, 28, [10]);
  q.game.timer2.elapsedMs = 600000;
  q.fireTimerExpiry();
  assert.equal(q.takeTimerExpiryPaint(), null, 'fireTimerExpiry converts silently');
});

/* ================= MFX-001: wall-only select accrual ================= */

test('MFX-001: advanceSelectClock accrues the STimer wall clock and commits like the frame path', () => {
  // EventMgr_drawSTimer @0x3d484 reads MC_knlCurrentTime (no frame cap): the
  // countdown accrues real elapsed ms. This seam carries the pump spillover
  // with the same commit rule as advanceGameTime, minus frame-counted steps.
  const s = freshRoP2();
  runOp(s, 64, [15, 0, 1, 2, 3, 40, 41, 42]);
  assert.equal(s.advanceSelectClock(14000), null, 'display still shows 1 s');
  assert.equal(s.select.timerElapsedMs, 14000);
  assert.equal(s.advanceSelectClock(1), 'timeout', '14001 ms commits, like advanceGameTime');
  assert.equal(getSwitchSelect(s.game, 40), 1, 'selectIds[cursor=0] := 1');
  assert.equal(s.select.closePhase, 2, 'timeout starts the fade at phase 2');
  assert.equal(s.effects.at(-1).type, 'selectTimeout');
});

test('MFX-001: advanceSelectClock steps no frames (fade phase + MainFrame untouched)', () => {
  const s = freshRoP2();
  runOp(s, 64, [15, 0, 1, 2, 3, 40, 41, 42]);
  const id = s.select.id;
  s.beginSelectConfirm(0, id); // closePhase 1: the fade owns the frame
  const frames = s.gameFrameCount;
  assert.equal(s.advanceSelectClock(5000), null, 'digits accrue under the fade, no commit');
  assert.equal(s.select.timerElapsedMs, 5000);
  assert.equal(s.select.closePhase, 1, 'no fade step: frame-counted state stays slice-owned');
  assert.equal(s.gameFrameCount, frames, 'no MainFrame step');
});

test('MFX-001: advanceSelectClock honours pause/skip/untimed/absent (advanceGameTime parity)', () => withStrictOriginalRoP2(() => {
  const s = freshRoP2();
  assert.equal(s.advanceSelectClock(1000), null, 'no select wait: nothing to accrue');
  runOp(s, 64, [15, 0, 1, 2, 3, 40, 41, 42]);
  assert.equal(s.setSelectTimerPaused(true), true);
  s.advanceSelectClock(60000);
  assert.equal(s.select.timerElapsedMs, 0, 'STimerPause(1): resume-without-accrue, like @0x3da94');
  assert.equal(s.select.timerPaused, false, 'resumed by the charge');
  s.skipping = true;
  s.advanceSelectClock(60000);
  assert.equal(s.select.timerElapsedMs, 0, 'skip: the frame returns before drawSTimer @0x3fb6c');
  s.skipping = false;
  const u = freshRoP2();
  runOp(u, 64, [0, 0, 1, 2, 3, 40, 41, 42]);
  assert.equal(u.advanceSelectClock(999999), null, 'untimed selects never tick');
  assert.equal(u.select.timerElapsedMs, 0);
  // S18-R4-04: guest currentTime uses ftime; signed rollback reduces elapsed time.
  s.select.timerElapsedMs = 5000;
  s.advanceSelectClock(-1000);
  assert.equal(s.select.timerElapsedMs, 4000, 'negative advance reduces elapsed choice time (signed rollback)');
  assert.throws(() => s.advanceSelectClock(Number.NaN), RangeError);
}));

test('S18-02/S18-05: the pack-2 pump feeds each admitted frame the real wall interval', () => {
  // timerCB @0x68c60 runs ONE Process/Render/flush per admitted timer;
  // MyTimer_setTimerAfterPaint @0x68b64 re-arms from the completed cost and
  // timerLoop @0x80a48 never drains a backlog. The wall clocks sample
  // MC_knlCurrentTime @0x79b6c (no 250 ms cap) through the same frame.
  const frameLoop = ROP2_HOST_SRC.frameLoop;
  assert.match(frameLoop, /async function rop2FrameOwnerOnce\(c, nowMs\)/,
    'one-shot frame owner');
  assert.match(frameLoop, /if \(!\(now \+ 10 > c\.state\.frame\.due\)\) return false;/,
    'kernel strict now+10 > due admission');
  assert.match(frameLoop, /const elapsed = c\.state\.frame\.lastSample > 0 \? Math\.max\(0, frameStart - c\.state\.frame\.lastSample\) : period;/,
    'the frame clock samples the uncapped wall interval between admitted frames');
  assert.match(frameLoop, /c\.rop2GameSlice\(elapsed\)/, 'the slice receives that interval');
  assert.match(frameLoop, /const delayMs = Math\.max\(10, period - clampFrameWallDelta\(c, after - frameStart, 'MyTimer_setTimerAfterPaint:clamp-negative-wall-delta'\)\);/,
    'signed after-paint cost: only the delay is floored at 10 ms (@0x68b84/@0x68bc8)');
  assert.match(frameLoop, /const armAt = readRop2WallMs\(c\);\s*\n\s*c\.state\.frame\.due = armAt \+ delayMs;/,
    'MC_knlSetTimer @0x79bb4 anchors the deadline on a second clock read');
  assert.doesNotMatch(frameLoop, /rop2ChargeStallSpillover/, 'the old spillover branch is gone');
  assert.match(frameLoop, /c\.state\.frame\.due = 0;\s*\n\s*c\.state\.frame\.lastSample = 0;/,
    'hide/show re-anchors both the deadline and the sample (hidden gap never charged as frames)');
});

/* ================= SP4: the wall clock runs on event frames ================= */

test('SP4: select-parked frames accrue the running chapter clock but never poll it', () => {
  // No TimerPause caller on the select path: EventMgr frames keep the wall
  // clock running (only explicit pause owners freeze it), while the
  // drawTimer POLL runs solely on GameFrame_Render @0x45880 / MiniGame PLAY
  // @0x687a8. So a select held past the alarm line accrues WITHOUT firing;
  // the next idle frame polls and fires.
  const s = freshRoP2();
  runOp(s, 28, [3]); // 180 s, running
  runOp(s, 29, [2, 18]); // alarm at 120 s remain
  runOp(s, 65, [0, 3, 4, 5, 14, 15]); // park an UNTIMED select (unit-safe shape, never commits)
  assert.equal(s.wait, 'select');
  for (let i = 0; i < 1201; i++) s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, 60050, '1201 event frames x 50 ms charged');
  assert.equal(s.game.timer2.tickAlarmMinutes, 2, 'no drawTimer poll on event frames: still armed below the line');
  assert.equal(s.game.timer2.paused, false, 'no pause owner on the select path');
  assert.ok(!s.effects.some((e) => e.type === 'timerAlarm'), 'no alarm dispatched mid-select');
});

test('SP4: accrueChapterTime is the poll-free wall charge (pause/off-gated, RangeError on bad deltas)', () => withStrictOriginalRoP2(() => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  assert.equal(s.accrueChapterTime(5000), 5000);
  assert.equal(s.game.timer2.elapsedMs, 5000);
  s.pauseGameTimer(true);
  assert.equal(s.accrueChapterTime(5000), 5000, 'paused: frozen, returns the word unchanged');
  s.pauseGameTimer(false);
  const q = freshRoP2();
  assert.equal(q.accrueChapterTime(5000), 0, 'timer off: no-op');
  assert.equal(s.accrueChapterTime(-1000), 4000, 'accrueChapterTime accepts negative deltas from clock rollback (decreases elapsed)');
  assert.throws(() => s.accrueChapterTime(Number.NaN), RangeError);
}));

test('SP4: only OK-verb dispatches pause the chapter (doingOkKey); ENTRY dispatches never do', () => {
  // The 18 TimerPause @0x430c0 callers pause on exactly three world-verb
  // paths: doingOkKey hit @0x30e10 / edge @0x30e78, the '*' arm @0x44f94,
  // and the select+menu arms @0x3d33c/@0x3d458. Scripted ENTRY dispatches
  // (postDrain, edge transit, situ fallthrough) run unpaused.
  const s = freshRoP2();
  runOp(s, 28, [10]);
  assert.equal(s.dispatchEvent(255, 13), false, 'no maps: rejects, like the @0x3fa60 bound');
  assert.equal(s.game.timer2.paused, false, 'ENTRY dispatch pauses nothing');
  const q = freshRoP2();
  runOp(q, 28, [10]);
  assert.equal(q.dispatchEvent(2, 11), false, 'no maps: rejects');
  assert.equal(q.game.timer2.paused, true, 'OK-hit dispatch pauses (doingOkKey @0x30e10)');
  assert.equal(q.game.triggerType, 2);
});

test('SP4: OK-at-edge pauses before the transit (doingOkKey @0x30e78); blocked edges pause nothing', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  setEdgeMap(s.game, 0, 7);
  assert.equal(s.moveEdge(1), false, 'no maps: the ENTRY transit rejects');
  assert.equal(s.game.timer2.paused, true, 'eligible edge pauses first (single-caller chain into onMsgMoveEdge)');
  const q = freshRoP2();
  runOp(q, 28, [10]);
  assert.equal(q.moveEdge(1), false, 'unmapped edge: edgeBlocked, no transit');
  assert.equal(q.game.timer2.paused, false, 'ineligible edge pauses nothing (falls to the type check)');
});

/* ================= ANA-03: chapter expiry tears the minigame down ================= */

test('ANA-03: timer expiry during PLAY aborts every minigame slot without a verdict (element switch @0x39b9c/@0x5b980)', () => {
  // MiniGame_Render's drawTimer(1) tail (@0x457d4 bit 44 := 1, TimerOff,
  // checkAndDoEvent(-1,13) @0x457f4) hands the element to
  // EventMgr_OnMsgEvent @0x39b9c, which replaces the minigame IMMEDIATELY
  // through the shared MainFrame setter (@0x5b980 — the same call
  // MiniGame_SetElementFunc makes @0x67d88): no verdict, no SUC/FAIL bit,
  // no resolveMinigame. The VM converts the wait synchronously (the host
  // contract the pump teardown below relies on); the host only disposes
  // the element and lets the converted wait run.
  // Synthetic scene: 14 condition chunks so id 13 is accepted; chunk 13 is
  // a bare func-ref byte to an empty func 0 (native shape, cf. the FIXED
  // test above).
  const chunks = [];
  for (let id = 0; id < 14; id += 1) {
    chunks.push({ id, hex: id === 13 ? '00' : (id === 0 ? '' : 'ff00') });
  }
  const mkSession = () => {
    const s = new RoP2GameSession({
      maps: [{
        id: 900, sceneId: 900, roomId: 0, imageId: 0, doors: [], sprites: [],
        conditions: { count: 14, chunks },
        functions: { count: 1, chunks: [{ id: 0, hex: '' }] },
        strings: { entries: [] },
      }],
      sprites: [],
      imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
      gamePack: ROP2_PACK, clearCount: 0,
    });
    s.loadMap(900);
    return s;
  };
  // One timed slot (4) and the confirmation-route slot (7, untimed): the
  // host check is wait-based, so every slot aborts the same way.
  for (const slot of [4, 7]) {
    const s = mkSession();
    runOp(s, 28, [1]); // 60000 ms chapter timer
    runOp(s, 20, [slot, 0]); // parse frame @0x3ec94 -> next tickEvent @0x3fa6c latches load pause @0x67cf0/0x67cf4
    assert.equal(s.wait, 'yield', `slot ${slot}: parse frame yield`);
    s.tick(0);
    assert.equal(s.wait, 'minigame', `slot ${slot}: parked`);
    // DGI-003: the first mode-1 call is the resume edge (unpause + poll,
    // accrue ~0); the running frame past the limit converts.
    assert.equal(s.advanceGameClock(60000, 1), null, `slot ${slot}: resume edge fires nothing`);
    const fired = s.advanceGameClock(60000, 1); // one in-play frame past the limit
    assert.equal(fired, 'expiry', `slot ${slot}: the mode-1 poll fires`);
    assert.notEqual(s.wait, 'minigame', `slot ${slot}: the handoff is gone the same frame`);
    assert.equal(s.pendingRequest, null, `slot ${slot}: no parked request survives`);
    assert.ok(s.effects.some((e) => e.type === 'minigameAbort' && e.via === 'timerExpiry' && e.slot === slot),
      `slot ${slot}: the host teardown signal`);
    assert.equal(getSwitchEvent(s.game, SUC_SWITCH[slot]), 0, `slot ${slot}: no SUC verdict bit`);
    assert.throws(() => s.resolveMinigame({ id: slot, outcome: 'success' }), /not waiting for minigame/,
      `slot ${slot}: resolving after the abort throws — the host must not resolve`);
  }
});

test('ANA-03-HOST: the pack-2 pump tears the minigame down when the VM converts its wait', () => {
  // The old pump kept stepping the dead element (ghost-playable, chunk-13
  // delayed until lock exit) and the late resolve threw into outcome
  // 'error'. The fixed pump disposes and clears rop2Mini the same frame,
  // without resolving.
  const minigames = ROP2_HOST_SRC.minigames;
  const frameLoop = ROP2_HOST_SRC.frameLoop;
  assert.match(minigames, /function onPostRoomTimer\(\)[\s\S]{0,900}?pollTimer'\)[\s\S]{0,460}?abortRop2Minigame\(c, 'timerExpiry'\)/,
    'the post-digit mode-1 poll aborts when it converts the wait');
  assert.equal((frameLoop.match(/\.minigameAdvanceClock\(/g) ?? []).length, 1,
    'the single admitted frame owns the only minigame clock charge');
  assert.match(minigames, /snapshot\(\)\?\.wait !== 'minigame'[\s\S]{0,180}abortRop2Minigame/,
    'the check is wait-based (fresh snapshot): every timed slot aborts, not only slot 7');
  const abortFn = readHostFunction(minigames, 'abortRop2Minigame');
  assert.ok(abortFn, 'the teardown helper exists');
  assert.match(abortFn, /disposeMiniGame\(mini\.state\)/, 'the abort disposes the element (Finalize @0x67db4)');
  assert.match(abortFn, /clearRop2MiniActive\(c\)/, 'the abort clears the host element');
  assert.match(abortFn, /d\.rop2MiniOutcome = 'aborted'/, 'the abort publishes a verdict-free outcome (never success/failure/error)');
  assert.equal(abortFn.includes('minigameResolve'), false, 'the abort never resolves (no SUC/FAIL write, no origin re-entry)');
});

test('S02-01: OptMenu_setValue @0x46788 speed cadence charges real sliceMs to chapter/playtime clocks', () => {
  // OptMenu_setValue @0x46788, MyTimer_setFrameRate @0x68aec (1000/fps: 142, 100, 76, 62, 52 ms).
  // GameFrame_getCurRemainTime @0x43058 computes remaining time based on real elapsed time.
  const frameLoop = ROP2_HOST_SRC.frameLoop;
  assert.ok(frameLoop.includes('const sliceMs = Number.isFinite(frameElapsedMs) && frameElapsedMs > 0'),
    'host rop2GameSlice charges the real admitted-frame interval (S18-02/S18-05)');
  assert.ok(frameLoop.includes("c.rop2VmFn('tick').call(session, clocks.sliceMs,"),
    'host rop2GameSlice passes actual sliceMs (plus the second clock sample) to session tick');
  assert.match(frameLoop, /\.minigameAdvanceClock\(sliceMs, null, \{ prePollMs: 0, deferPoll: true \}\);/,
    'minigame Process accrues actual sliceMs while Render owns the two clock reads');

  const s = freshRoP2();
  // Arm chapter timer with 10 minutes (600,000 ms) via op28[10]
  runOp(s, 28, [10]);
  assert.equal(s.game.timer2.limitMs, 600000);
  assert.equal(s.game.timer2.elapsedMs, 0);

  // At speed 0 (142 ms), 10 frames consume 1420 ms
  const speed0Slice = 142;
  for (let i = 0; i < 10; i++) {
    s.tick(speed0Slice);
  }
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 600000 - 10 * speed0Slice); // 598580 ms
  assert.equal(s.game.playTimeMs, 10 * speed0Slice); // 1420 ms
});

test('S02-01: terminal cadence separates native animation frame from actual wall-time delta across all 5 speeds', () => {
  // OptMenu_setValue 0x467f8..0x46808 reads 7/10/13/16/19 FPS.
  // MyTimer_setFrameRate 0x68aec..0x68afc sets 1000/FPS (142, 100, 76, 62, 52 ms).
  // Each native GameFrame_drawGameOver @0x437c8 / EventMgr_drawStaff @0x3b874 advances exactly 1 animation frame
  // per timer tick, while chapter/playtime clocks accrue the real wall-time delta.
  const frameLoop = ROP2_HOST_SRC.frameLoop;
  assert.match(frameLoop, /c\.state\.session\.host\.gameover\.stepFrame\(frame\.sliceMs, \(c\.rop2\.session\?\.gameFrameCount \| 0\) & 1\);/);
  assert.match(frameLoop, /c\.state\.session\.host\.credits\.stepFrame\(frame\.sliceMs\);/);

  const SPEEDS = [142, 100, 76, 62, 52];
  const EXPECTED_MS = [1420, 1000, 760, 620, 520];

  for (let sIdx = 0; sIdx < SPEEDS.length; sIdx++) {
    const speed = SPEEDS[sIdx];
    const expectedMs = EXPECTED_MS[sIdx];

    // 1. Test gameover adapter
    const goSession = freshRoP2();
    goSession.game.timer2.loaded = true;
    goSession.game.timer2.limitMs = 600000;
    goSession.game.timer2.elapsedMs = 0;
    goSession.game.timer2.paused = false;

    const goCtx = {
      gameTickMs: 50,
      session: {
        gameoverId: () => 7,
        gameoverChapterFrame: (ms) => goSession.accrueChapterTime(ms),
        gameoverPlayFrame: (ms) => goSession.accruePlayTime(ms),
        gameoverFlushEndings: () => {},
        gameoverResolve: () => {},
        gameoverFinish: () => {},
      },
    };
    const goAdapter = createRoP2GameOverAdapter(goCtx);
    goAdapter.mount({ endingId: 7 });

    for (let i = 0; i < 10; i++) {
      goAdapter.stepFrame(speed);
    }
    assert.equal(goAdapter.status().frame, 10, `speed ${speed} gameoverFrame should be exactly 10`);
    assert.equal(goSession.game.timer2.elapsedMs, expectedMs, `speed ${speed} chapter elapsed should be ${expectedMs} ms`);
    assert.equal(goSession.game.playTimeMs, expectedMs, `speed ${speed} playtime should be ${expectedMs} ms`);

    // 2. Test credits adapter
    const crSession = freshRoP2();
    crSession.game.timer2.loaded = true;
    crSession.game.timer2.limitMs = 600000;
    crSession.game.timer2.elapsedMs = 0;
    crSession.game.timer2.paused = false;

    const crCtx = {
      gameTickMs: 50,
      session: {
        creditsFinished: () => {},
        creditsChapterFrame: (ms) => crSession.accrueChapterTime(ms),
        creditsPlayFrame: (ms) => crSession.accruePlayTime(ms),
      },
    };
    const crAdapter = createRoP2CreditsAdapter(crCtx);
    crAdapter.mount({ text: 'Line 1\nLine 2\nLine 3' });

    for (let i = 0; i < 10; i++) {
      crAdapter.stepFrame(speed);
    }
    assert.equal(crAdapter.status().frame, 10, `speed ${speed} creditsFrame should be exactly 10`);
    assert.equal(crSession.game.timer2.elapsedMs, expectedMs, `speed ${speed} chapter elapsed should be ${expectedMs} ms`);
    assert.equal(crSession.game.playTimeMs, expectedMs, `speed ${speed} playtime should be ${expectedMs} ms`);
  }
});

test('S02-01: native boot rule: splash title runs at 50 ms pitch even if saved options speed is 142 ms', () => {
  // APK onStartApp @0x2e700 -> MyTimer_setTimer @0x68c50 -> setFrameRateMenu @0x68b4c installs 20 FPS (50 ms).
  // OptMenu_setValue @0x46808 -> MyTimer_changeDefaultFps @0x68b0c only modifies the default in-game FPS
  // at timer+0x10, leaving active period at timer+8 at 50 ms.
  // In the real host, hostCtx.gameplayCadence reads getRoP2FrameSliceMs() which is 50 ms at boot.
  // Even with saved gameTickMs mutated to 142, boot title advances against 50 ms pitch:
  // 10 slices of 142 ms (1420 ms total) advance 1420 / 50 = 28 frames.
  const hostCtx = {
    gameTickMs: 50,
    gameplayCadence: () => 50, // native boot installs menu rate (50 ms)
    assets: () => ({}),
    content: () => null,
    session: null,
  };
  const title = createRoP2TitleAdapter(hostCtx);
  title.mount({ splash: true });

  // Replay saved options speed (speed=7: 142 ms)
  hostCtx.gameTickMs = 142;

  for (let i = 0; i < 10; i++) {
    title.tick(142);
  }

  assert.equal(title.status().splashFrame, 28, 'boot title runs at 50 ms pitch: 10 slices of 142 ms advance 28 frames');
});

test('S02-01: post-run title persistence: title advances 1 frame per slice under live 142 ms cadence', () => {
  // Post-run case: after gameplay at 142 ms, returning to title preserves the live 142 ms period
  // (LoadFrame lw5 / MenuFrame_OnMsgOpen calls no MyTimer setter).
  // MyTimer_setTimerAfterPaint @0x68b64 runs 1 Process/Render per timerCB callback:
  // each admitted slice of 142 ms advances exactly 1 frame.
  const hostCtx = {
    gameTickMs: 142,
    gameplayCadence: () => 142, // post-run live cadence persists at 142 ms
    assets: () => ({}),
    content: () => null,
    session: null,
  };
  const title = createRoP2TitleAdapter(hostCtx);
  title.mount({ splash: true });

  for (let i = 0; i < 10; i++) {
    title.tick(142);
  }

  assert.equal(title.status().splashFrame, 10, 'post-run title advances 1 frame per slice over 10 slices of 142 ms');
});

test('S13-03: minigame deadline frame count scales with getRoP2FrameSliceMs (MC_knlCurrentTime @0x660b8)', () => {
  // Disassembly 0x660b8/0x660dc calls MC_knlCurrentTime; MyTimer_setFrameRate @0x68ad4 stores floor(1000/fps).
  // At 7 fps (142 ms), 25000 ms timer (fails at <= 1000 ms remaining, i.e. elapsed >= 24001 ms):
  // ceil(24001 / 142) = 170 frames (24140 ms).
  // At 10 fps (100 ms): ceil(24001 / 100) = 241 frames (24100 ms).
  // At 13 fps (76 ms): ceil(24001 / 76) = 316 frames (24016 ms).
  // At 16 fps (62 ms): ceil(24001 / 62) = 388 frames (24056 ms).
  // At 19 fps (52 ms): ceil(24001 / 52) = 462 frames (24024 ms).
  const frameLoop = ROP2_HOST_SRC.frameLoop;
  assert.ok(frameLoop.includes('function runRop2GameSlice(c, frameElapsedMs = getRoP2FrameSliceMs())'),
    'rop2GameSlice reads the live getRoP2FrameSliceMs period');
  assert.ok(frameLoop.includes('mini.clockMs += sliceMs;'),
    'rop2Mini.clockMs advances by the live getRoP2FrameSliceMs period');
  assert.match(frameLoop, /\.minigameAdvanceClock\(sliceMs/,
    'minigameAdvanceClock advances by the live getRoP2FrameSliceMs period');

  const CADENCE_TESTS = [
    { period: 142, expectedFrames: 170, elapsed: 24140 },
    { period: 100, expectedFrames: 241, elapsed: 24100 },
    { period: 76,  expectedFrames: 316, elapsed: 24016 },
    { period: 62,  expectedFrames: 388, elapsed: 24056 },
    { period: 52,  expectedFrames: 462, elapsed: 24024 },
  ];
  for (const { period, expectedFrames, elapsed } of CADENCE_TESTS) {
    let clockMs = 1000;
    let frames = 0;
    let st = createMiniGame(4, { rng: () => 0, nowMs: clockMs });
    st = stepMiniGame(st, { type: 'key', key: KEY.OK, nowMs: clockMs }).state;
    while (st.popup === 'play') {
      frames++;
      clockMs += period;
      st = stepMiniGame(st, { nowMs: clockMs, frames: 1 }).state;
    }
    assert.equal(frames, expectedFrames, `period ${period} ms expires at frame ${expectedFrames}`);
    assert.equal(clockMs - 1000, elapsed, `period ${period} ms expires after ${elapsed} ms`);
  }
});

test('S13-06: minigame popup pauses chapter timer and freezes result dwell until ShowNotify unpause (ORIGINAL-BUG P2-S13-06 @0x4314c/@0x65bf8)', async () => {
  // Disassembly: MiniGame_SetPop @0x65bf4-0x65bf8 calls GameFrame_TimerPause(1).
  // Solving a minigame puzzle transitions popup to 'success', which must pause the chapter timer.
  // GameFrame_TimerPause @0x43100-0x4311c banks now-start before setting the paused result.
  // Dwell frames during result do NOT accrue chapter time (freezes at banked time).
  // Only a subsequent ShowNotify (GameFrame_ShowNotify @0x4314c) unpauses the timer to accrue time.
  const minigames = ROP2_HOST_SRC.minigames;
  const frameLoop = ROP2_HOST_SRC.frameLoop;
  assert.match(minigames, /onPopup: \(\) => pauseRop2MiniChapter\(c, input\)/,
    'SetPop invokes the host chapter pause at the family transition');
  assert.match(minigames, /function pauseRop2MiniChapter\(c, input\)[\s\S]{0,1600}accrueChapterTime'\)\.call\(c\.rop2\.session,\s*unchargedMs\);[\s\S]{0,200}pauseGameTimer'\)\.call\(c\.rop2\.session, true\)/,
    'the shared popup/exit pause banks through the actual transition before pausing');
  assert.match(frameLoop, /ORIGINAL-BUG P2-S13-06[\s\S]{0,900}pauseGameTimer'\)\.call\(c\.rop2\.session,\s*false\)/,
    'rop2OnAppShow unpauses the chapter timer when rop2Mini is active');
  assert.match(frameLoop, /function accrueRop2MiniDwellClocks\(c, sliceMs\)[\s\S]{0,240}accrueChapterTime'\)\.call\(c\.rop2\.session, sliceMs\)/,
    'rop2GameSlice accrues chapter time behind minigame popups');

  // Helper to solve slot-7 tile puzzle through actual host mount/pump/slice/lifecycle bodies
  const solveSlot7 = async (h, { finalDropGap = 50 } = {}) => {
    let ts = 1000;
    h.pump(ts);
    h.key(KEY.OK); // Dismiss intro
    ts += 50;
    h.pump(ts);

    const moveCursor = (target) => {
      let guard = 0;
      while (h.getMini().state.cursor !== target && guard++ < 64) {
        const { cursor } = h.getMini().state;
        let k;
        if (cursor > target + 3) k = KEY.UP;
        else if (cursor < target - 3) k = KEY.DOWN;
        else if (cursor % 4 > target % 4) k = KEY.LEFT;
        else if (cursor % 4 < target % 4) k = KEY.RIGHT;
        else break;
        h.key(k);
        ts += 50;
        h.pump(ts);
      }
    };

    for (let i = 0; i < 16; i += 1) {
      const j = h.getMini().state.tiles.indexOf(i);
      if (j === i) continue;
      moveCursor(i);
      h.key(KEY.OK); // pick up
      ts += 50;
      h.pump(ts);
      moveCursor(j);
      h.key(KEY.OK); // drop!
      if (i === 12) {
        ts += finalDropGap;
      } else {
        ts += 50;
      }
      h.pump(ts);
      if (h.getMini().state.popup === 'play') {
        h.key(null);
        ts += 50;
        h.pump(ts);
      }
    }
    return ts;
  };

  // Schedule 1: Regular 50 ms cadence
  const s1 = freshRoP2();
  runOp(s1, 28, [3]); // 3-minute timer = 180,000 ms
  assert.equal(s1.game.timer2.limitMs, 180000);
  assert.equal(s1.game.timer2.paused, false);
  s1.pendingRequest = { type: 'minigame', slot: 7 };
  s1.wait = 'minigame';

  const h1 = createRealRoP2HostContext({ session: s1 });
  await h1.mount();
  assert.equal(s1.game.timer2.paused, true, 'mount pauses chapter timer (MiniGame_LoadMiniGame @0x67cf4)');

  let ts1 = await solveSlot7(h1, { finalDropGap: 50 });
  assert.equal(h1.getMini().state.popup, 'success');
  // MiniGame_SetPop @0x65bf8 paused the chapter timer:
  assert.equal(s1.game.timer2.paused, true);
  // Native MiniGame_Render/SetPop/TimerPause with the 88 legal slot-7 inputs banks 4350 ms:
  assert.equal(s1.game.timer2.elapsedMs, 4350, 'exact native MiniGame_Render/SetPop/TimerPause with 88 inputs banks 4350 ms at regular cadence');

  // Result dwell: 1200 frames (60 seconds) pass without hide/show:
  for (let i = 0; i < 1200; i++) {
    ts1 += 50;
    h1.pump(ts1);
  }
  assert.equal(s1.game.timer2.elapsedMs, 4350, 'ordinary result dwell freezes chapter clock at banked time (0 ms added)');

  // Now an app hide/show occurs: GameFrame_ShowNotify @0x4314c unpauses the chapter timer:
  h1.onHide();
  h1.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  h1.pump(ts1);
  assert.equal(s1.game.timer2.paused, false, 'ShowNotify unpauses chapter timer');

  // Waiting 60 seconds (60,000 ms) behind the popup after ShowNotify accrues chapter time:
  // Native GameFrame_ShowNotify @0x4314c -> TimerPause(0) @0x430f4 stamps the current time
  // immediately, so the anchor is set at the ShowNotify instant. Pump at the same timestamp
  // to re-anchor rop2PumpLastTs (dt=0), then 1200 slices of 50 ms elapse exactly 60,000 ms:
  for (let i = 0; i < 1200; i++) {
    ts1 += 50;
    h1.pump(ts1);
  }
  assert.equal(s1.game.timer2.elapsedMs, 4350 + 60000, 'accrues chapter time behind popup after ShowNotify unpause');

  // Schedule 2: 100 ms pump interval immediately before the final legal slot-7 drop
  const s2 = freshRoP2();
  runOp(s2, 28, [3]);
  assert.equal(s2.game.timer2.limitMs, 180000);
  assert.equal(s2.game.timer2.paused, false);
  s2.pendingRequest = { type: 'minigame', slot: 7 };
  s2.wait = 'minigame';

  const h2 = createRealRoP2HostContext({ session: s2 });
  await h2.mount();
  assert.equal(s2.game.timer2.paused, true);

  let ts2 = await solveSlot7(h2, { finalDropGap: 100 });
  assert.equal(h2.getMini().state.popup, 'success');
  assert.equal(s2.game.timer2.paused, true);
  assert.equal(s2.game.timer2.elapsedMs, 4400, 'banks 4400 ms across 100 ms pump interval before final slot-7 drop (native TimerPause @0x43100)');

  // Dwell 1200 frames:
  for (let i = 0; i < 1200; i++) {
    ts2 += 50;
    h2.pump(ts2);
  }
  assert.equal(s2.game.timer2.elapsedMs, 4400, 'ordinary result dwell freezes chapter clock at banked time (0 ms added)');

  // ShowNotify unpause + 60s dwell:
  // Same pattern: pump at the same timestamp to re-anchor, then 1200 × 50 ms = 60,000 ms:
  h2.onHide();
  h2.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  h2.pump(ts2);
  assert.equal(s2.game.timer2.paused, false);
  for (let i = 0; i < 1200; i++) {
    ts2 += 50;
    h2.pump(ts2);
  }
  assert.equal(s2.game.timer2.elapsedMs, 4400 + 60000, 'accrues chapter time behind popup after ShowNotify unpause');

  // Full gap schedule matrix: final-drop gaps of 50, 75, 100, 125, 250, 300 ms bank 4350, 4375, 4400, 4425, 4550, 4600 ms
  const dropGaps = [
    { gap: 50, expected: 4350 },
    { gap: 75, expected: 4375 },
    { gap: 100, expected: 4400 },
    { gap: 125, expected: 4425 },
    { gap: 250, expected: 4550 },
    { gap: 300, expected: 4600 },
  ];
  for (const { gap, expected } of dropGaps) {
    const s = freshRoP2();
    runOp(s, 28, [3]);
    s.pendingRequest = { type: 'minigame', slot: 7 };
    s.wait = 'minigame';
    const h = createRealRoP2HostContext({ session: s });
    await h.mount();
    await solveSlot7(h, { finalDropGap: gap });
    assert.equal(s.game.timer2.elapsedMs, expected, `final-drop gap ${gap} ms banks native ${expected} ms`);
  }

  // Demonstrate failure on the broken actual-pump path: replacing the REAL
  // admitted interval with the nominal 50 ms slice banks 4350 instead of the
  // native 4400 (GameFrame_TimerPause @0x43100 banks now-start).
  const sMut = freshRoP2();
  runOp(sMut, 28, [3]);
  sMut.pendingRequest = { type: 'minigame', slot: 7 };
  sMut.wait = 'minigame';
  const hMut = createRealRoP2HostContext({ session: sMut });
  const origMiniStep = hMut.c.rop2MiniStep;
  hMut.c.rop2MiniStep = (input) => {
    if (hMut.c.state.mini.active) hMut.c.state.mini.active.lastSliceMs = getRoP2FrameSliceMs();
    return origMiniStep(input);
  };
  await hMut.mount();
  await solveSlot7(hMut, { finalDropGap: 100 });
  assert.equal(sMut.game.timer2.elapsedMs, 4350, 'mutant masking pump carry banks 4350 instead of native 4400');
});

test('S13-V01: returning to a minigame forces 20 fps (50ms) frame slice on resume, preserved across abort and exit loader until GameFrame idle (ORIGINAL-BUG P2-S13-V01 @0x5c078/@0x68b4c; S13-R3-01 @0x67ee8/@0x43304)', async () => {
  // Disassembly: MainFrame_ShowNotify @0x5c048 calls installed ShowNotify, then at 0x5c078 calls
  // MyTimer_setTimer @0x68c04 -> MyTimer_setFrameRateMenu @0x68b4c, which passes 20 fps (50 ms)
  // to MyTimer_setFrameRate @0x68ad4. MiniGame_SetElementFunc @0x67d40 has no restoration logic,
  // so the effective cadence becomes 50 ms (20 fps).
  // Neither timer-expiry abort (EventMgr_OnMsgEvent @0x39b9c / MiniGame_Finalize @0x67db4) nor
  // normal minigame exit (MiniGame_ExitMiniGame @0x67ee8 -> LoadFrame_setLoadWhat(4) @0x5b598)
  // touches _mTimer: MyTimer_setFrameRateDefault @0x68b2c has a single caller in the entire ELF,
  // GameFrame_SetElementFunc+0x10 @0x43304, so the inherited 50 ms persists across LoadFrame(4)
  // and any origin-room entry event until GameFrame_SetElementFunc installs GameFrame idle.
  const frameLoop = ROP2_HOST_SRC.frameLoop;
  const minigames = ROP2_HOST_SRC.minigames;
  assert.match(frameLoop, /P2-S13-V01[\s\S]{0,900}setRoP2FrameSliceMs\(50\)/,
    'rop2OnAppShow forces 20 fps (50ms) frame slice when rop2Mini is active');
  const resolveBody = readHostFunction(minigames, 'resolveRop2Minigame');
  const abortBody = readHostFunction(minigames, 'abortRop2Minigame');
  assert.ok(resolveBody && abortBody, 'resolveRop2Minigame and abortRop2Minigame exist in the minigame lane');
  assert.doesNotMatch(resolveBody, /restoreRoP2DefaultFrameSliceMs|installRoP2DefaultFrameRate/,
    'resolveRoP2Minigame (MiniGame_ExitMiniGame @0x67ee8) never restores saved cadence before LoadFrame(4)');
  assert.doesNotMatch(abortBody, /restoreRoP2DefaultFrameSliceMs|installRoP2DefaultFrameRate/,
    'abortRoP2Minigame (MiniGame_Finalize @0x67db4) never restores saved cadence');
  assert.match(frameLoop, /\(head\.minigameExitLoaderAtHead\s*&&\s*returnedToIdle\)\s*\|\|\s*\(head\.eventMgrBusyAtHead\s*&&\s*returnedToIdle\)[\s\S]{0,400}installRoP2DefaultFrameRate\(\)/,
    'GameFrame_SetElementFunc return to idle restores default frame rate (0x43304)');

  // Verify cadence behavior and ownership boundary through the real host functions:
  // S07-01: row-3 only stages the gameplay default; the active menu rate
  // stays 50 ms until GameFrame_SetElementFunc installs it.
  applyRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 10, periodMs: 100 });
  setRoP2FrameSliceMs(50);
  assert.equal(getRoP2FrameSliceMs(), 50);
  assert.equal(getDefaultRoP2FrameSliceMs(), 100);

  const mkHost = () => {
    const session = freshRoP2();
    session.pendingRequest = { type: 'minigame', slot: 2 };
    session.wait = 'minigame';
    return createRealRoP2HostContext({ session });
  };

  // App resume during minigame forces 50ms active period over a previously installed 100ms rate:
  installRoP2DefaultFrameRate();
  assert.equal(getRoP2FrameSliceMs(), 100);
  const hAbort = mkHost();
  await hAbort.mount();
  hAbort.onHide();
  hAbort.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  hAbort.pump(1000);
  assert.equal(getRoP2FrameSliceMs(), 50, 'ShowNotify forces 50ms active period');
  assert.equal(getDefaultRoP2FrameSliceMs(), 100, 'saved default remains 100ms');

  // Timer expires during minigame (via='timerExpiry'): abort disposes element without restoring frame rate:
  assert.equal(hAbort.c.abortRop2Minigame('timerExpiry'), true);
  assert.equal(getRoP2FrameSliceMs(), 50, 'timerExpiry abort leaves 50ms active period for EventMgr dialogue');
  assert.equal(getDefaultRoP2FrameSliceMs(), 100, 'saved default remains 100ms');

  // Normal exit (resolveRoP2Minigame -> LoadFrame(4)) also preserves inherited 50ms until GameFrame idle:
  const hResolve = mkHost();
  await hResolve.mount();
  await hResolve.c.resolveRop2Minigame(hResolve.getMini().state);
  assert.equal(hResolve.session.wait, 'loader');
  assert.equal(getRoP2FrameSliceMs(), 50, 'MiniGame_ExitMiniGame @0x67ee8 leaves 50ms active period across LoadFrame(4) and entry event');
  assert.equal(getDefaultRoP2FrameSliceMs(), 100, 'saved default remains 100ms');

  // Event / exit-loader completes and returns to GameFrame idle (GameFrame_SetElementFunc @0x43304):
  installRoP2DefaultFrameRate();
  assert.equal(getRoP2FrameSliceMs(), 100, 'GameFrame_SetElementFunc @0x43304 restores saved default');

  // Reset back to standard 50ms live/default for other tests (S07-01: a
  // row-3 intent only stages the default; the live pump keeps its rate).
  applyRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 20, periodMs: 50 });
  setRoP2FrameSliceMs(50);
  assert.equal(getRoP2FrameSliceMs(), 50);
});

test('P2-S06-18: every pack-2 app resume forces 20 fps (50 ms), not only a minigame resume', () => {
  // MainFrame_ShowNotify @0x5c048 (the generic lifecycle owner installed by
  // MainFrame_Initialize) calls MyTimer_setTimer @0x68c04, which calls
  // MyTimer_setFrameRateMenu @0x68b4c: mov r0,#0x14 (20 fps) -> 50 ms. The
  // call is unconditional — MiniGame_SetElementFunc is not consulted — so a
  // plain room/title resume overwrites the Options row-3 speed too.
  const session = freshRoP2();
  const h = createRealRoP2HostContext({ session });
  // The player selected row-3 10 fps (100 ms) before backgrounding.
  applyRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 10, periodMs: 100 });
  h.sandbox.setRoP2FrameSliceMs(100); // sandbox mirror of the active cadence
  h.onHide();
  h.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  h.pump(1000);
  assert.equal(h.sandbox.getRoP2FrameSliceMs(), 50, 'resume forces the native 20 fps active period');
  assert.equal(h.sandbox.hostCtx.gameTickMs, 50, 'host pump tick matches the forced slice');
  assert.equal(h.canvas.dataset.rop2FrameSliceMs, '50', 'published frame slice is 50 ms');
  // Restore the shared cadence for the tests that follow (S07-01 default 50).
  applyRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 20, periodMs: 50 });
  setRoP2FrameSliceMs(50);
  restoreRoP2DefaultFrameSliceMs();
  setRoP2FrameSliceMs(50);
});

test('S14-07: minigame final interval is banked onto chapter timer on result or cancellation (MiniGame_SetPop @0x65bbc, ExitMiniGame @0x67ee8, GameFrame_TimerPause @0x430c0)', () => {
  // Disassembly:
  // MiniGame_SetPop @0x65bbc: 0x65bf8 calls GameFrame_TimerPause(1) on transition to non-PLAY.
  // MiniGame_ExitMiniGame @0x67ee8: 0x67f28 calls GameFrame_TimerPause(1) before loading origin room.
  // GameFrame_TimerPause @0x430c0..0x4311c adds currentTime - start to accumulated elapsed time.
  const minigames = ROP2_HOST_SRC.minigames;
  assert.match(minigames, /MiniGame_SetPop @0x65bbc[\s\S]{0,2500}accrueChapterTime[\s\S]{0,400}pauseGameTimer/,
    'rop2MiniStep banks elapsed chapter time and pauses timer on minigame transition out of PLAY');

  // Verify host rop2MiniStep execution with Puzzle cancellation (CLR):
  // Puzzle slot 7 started at 100ms, cancelled at 500ms (400ms banked in 50ms frames).
  const s = freshRoP2();
  runOp(s, 28, [3]); // 3-minute chapter timer = 180000ms
  assert.equal(s.game.timer2.limitMs, 180000);
  assert.equal(s.game.timer2.elapsedMs, 0);

  let resolvedOutcome = null;
  const makeMiniStepContext = (session, mini) => {
    const c = {
      patchPolicy: null,
      canvas: { dataset: {}, width: 240, height: 400 },
      rop2: { session },
      rop2VmFn: (name) => session[name],
      rop2PublishWaitState: () => {},
      rop2Status: () => {},
      state: createRop2HostState({ patchPolicy: null }),
    };
    c.state.session.host = { audio: { handle: () => {} } };
    c.state.session.sessionObj = {
      minigameResolve: ({ outcome }) => {
        resolvedOutcome = outcome;
        session.pauseGameTimer(true);
      },
    };
    c.state.mini.active = mini;
    return c;
  };
  // A tick here is the Render half of the real host's split Process/paint path.
  const runHostStep = (c, input) => rop2MiniStep(c, input.type === 'tick' ? { ...input, draw() {} } : input);

  const rop2Mini = {
    slot: 7,
    state: stepMiniGame(createMiniGame(7, { nowMs: 0 }), { type: 'key', key: KEY.OK, nowMs: 100 }).state,
    clockMs: 100,
  };
  assert.equal(rop2Mini.state.popup, 'play');
  s.pauseGameTimer(false); // resumed in PLAY
  const c1 = makeMiniStepContext(s, rop2Mini);

  // Run 7 in-play frames (150ms to 450ms): each running frame advances chapter clock by 50ms
  for (let t = 150; t <= 450; t += 50) {
    s.accrueChapterTime(50);
  }
  assert.equal(s.game.timer2.elapsedMs, 350);

  // Frame 8 at 500ms: player cancels with CLR.
  // The final 50ms interval must be banked before exit!
  runHostStep(c1, { type: 'key', key: KEY.CLR, nowMs: 500 });
  assert.equal(resolvedOutcome, 'failure');
  assert.equal(s.game.timer2.elapsedMs, 400, 'the final 50ms interval was banked on cancellation (180000 - 400 = 179600 remain)');
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 179600);
  assert.equal(s.game.timer2.paused, true, 'timer is paused on exit');

  // Verify host rop2MiniStep execution with Balance timeout transition:
  // 10-minute timer (600000ms), Balance slot 6 from 100ms to 9150ms.
  // At 9150ms (remaining 950ms < 1000ms, secs === 0), SetPop(1) pauses and banks the final 50ms interval (9050ms banked).
  const s2 = freshRoP2();
  runOp(s2, 28, [10]); // 600000ms limit
  s2.pauseGameTimer(false);
  const rop2MiniB = {
    slot: 6,
    state: stepMiniGame(createMiniGame(6, { rng: () => 10, nowMs: 0 }), { type: 'key', key: KEY.OK, nowMs: 100 }).state,
    clockMs: 100,
  };
  const c2 = makeMiniStepContext(s2, rop2MiniB);
  const runHostStepB = (input) => runHostStep(c2, input);
  for (let t = 150; t <= 9100; t += 50) s2.accrueChapterTime(50);
  assert.equal(s2.game.timer2.elapsedMs, 9000);
  runHostStepB({ type: 'tick', nowMs: 9150, frames: 1 });
  assert.equal(s2.game.timer2.elapsedMs, 9050, 'the final 50ms interval was banked on popup transition (600000 - 9050 = 590950 remain)');
  assert.equal(s2.game.timer2.limitMs - s2.game.timer2.elapsedMs, 590950);
  assert.equal(s2.game.timer2.paused, true, 'chapter timer is paused on result popup');

  // Resume app behind the popup: GameFrame_ShowNotify @0x4314c unpauses the chapter timer
  s2.pauseGameTimer(false);
  assert.equal(s2.game.timer2.paused, false);

  // Nine 50ms popup frames dwell with chapter timer running behind the popup:
  for (let f = 1; f <= 9; f += 1) {
    s2.accrueChapterTime(50);
    runHostStepB({ type: 'tick', nowMs: 9150 + f * 50, frames: 1 });
  }
  assert.equal(s2.game.timer2.elapsedMs, 9500);

  // Frame 10: player presses OK on popup to exit minigame (ExitMiniGame @0x67ee8..0x67f28)
  // Newly done exit must bank the final 50ms interval and pause the chapter timer:
  runHostStepB({ type: 'key', key: KEY.OK, nowMs: 9650 });
  assert.equal(s2.game.timer2.elapsedMs, 9550, 'exit interval is banked on newly done exit after resume (9500 + 50 = 9550)');
  assert.equal(s2.game.timer2.paused, true, 'chapter timer is paused on minigame exit');

  // Double-charge prevention: a minigame exiting without resume stays paused and does not bank extra
  const s3 = freshRoP2();
  runOp(s3, 28, [10]);
  s3.pauseGameTimer(false);
  const rop2MiniC = {
    slot: 6,
    state: stepMiniGame(createMiniGame(6, { rng: () => 10, nowMs: 0 }), { type: 'key', key: KEY.OK, nowMs: 100 }).state,
    clockMs: 100,
  };
  const c3 = makeMiniStepContext(s3, rop2MiniC);
  const runHostStepC = (input) => runHostStep(c3, input);
  for (let t = 150; t <= 9100; t += 50) s3.accrueChapterTime(50);
  runHostStepC({ type: 'tick', nowMs: 9150, frames: 1 });
  assert.equal(s3.game.timer2.elapsedMs, 9050);
  assert.equal(s3.game.timer2.paused, true);
  // Dwell 5 frames while paused (no resume):
  for (let f = 1; f <= 5; f += 1) {
    runHostStepC({ type: 'tick', nowMs: 9150 + f * 50, frames: 1 });
  }
  assert.equal(s3.game.timer2.elapsedMs, 9050);
  // Dismiss popup while still paused:
  runHostStepC({ type: 'key', key: KEY.OK, nowMs: 9450 });
  assert.equal(s3.game.timer2.elapsedMs, 9050, 'no double charge on exit when timer remained paused');
  assert.equal(s3.game.timer2.paused, true);
});

test('phone cases never touch the chapter/stimer clock (blindness pin)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  for (const name of ['timer2', 'fireTimerExpiry', 'pollTimer', 'advanceGameClock',
    'pauseGameTimer', 'drawSTimer', 'chapter-timer', 'timerAlarm', 'timerExpiry',
    'initTimeGameOver']) {
    assert.equal(code.includes(name), false, `cases.mjs executes no '${name}' (blind to this suite)`);
  }
  const mentions = src.match(/initTimeGameOver/g) ?? [];
  assert.equal(mentions.length, 1, 'initTimeGameOver appears exactly once in cases.mjs (a comment, never an assertion)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-title-banner.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-title-banner", async () => {
/** RoP2 (pack 2) op48 map-title banner parity (TS-01).
 *
 *  Native: GameFrame_drawTitle @0x43d44 (libroomofprey2.arm32, text VA ==
 *  file offset), reached from EventMgr_Render @0x3fc1c and the
 *  GameFrame_Render tail @0x458a4 while the [event+0x370] counter byte is
 *  non-negative. op48 (@0x3ec18) arms step 0 + loads the i/IMG_G_T bank;
 *  tickMovie case 48 (@0x3df70) blocks until drawTitle terminates the run
 *  at step 25 (strb -1 @0x43e24). Every step 0..24 paints the fullscreen
 *  black DM_FillRectAlphaRGB fade (percent 20/40/60../50/40/30/20/10/0);
 *  steps 1..13 add the G_T card: child-6 bands at (CX,CY-120)/(CX,CY+54)
 *  (top plain flip 0x10, bottom V flip 4, blend 3 multiply), child 7 at
 *  (CX,CY) on steps 2..7, the four 0x707070 rules, the floor art
 *  (MiniMap_getFloor(_iMiniMapIdx) = first k with _iMapIdx[k] >= idx else
 *  5, bounds 6/13/20/29/36 @0x8d474) sliding 172->179, and the white room
 *  title sliding 215->207 (anchor 1 = centred).
 *
 *  The port held the wait + the input gate but painted nothing; these tests
 *  pin the words and the paint (opening site scene 0 + map-entry sites).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const MANIFEST = readJson(path.join(ASSETS, 'manifest.json'));
const IMAGES = new Map(MANIFEST.images.map((i) => [i.id, i]));
const GT = MANIFEST.records.find((r) => r.name === 'i/IMG_G_T');
const GT_SRC = GT.imageIds.map((id) => IMAGES.get(id).src);
const GT_DIM = new Map(MANIFEST.images.map((i) => [i.src, { width: i.width, height: i.height }]));
const norm = (v) => String(v).replaceAll('\\', '/').toLowerCase();
const gtChildOfLoad = (src) => GT_SRC.findIndex((s) => norm(src).endsWith(norm(s)) || norm(s).endsWith(norm(src)));

/* ---------------------------------------------------------- native words */

test('native words: op48 arms step 0 and loads the i/IMG_G_T bank', () => {
  assert.equal(u32(0x3eab0), 0xea000058, 'onFunctions index-48 word -> 0x3ec18');
  assert.equal(u32(0x3ec20), 0xe5c35370, 'strb r5,[r3,#0x370] — step 0');
  assert.equal(u32(0x3ec24), 0xeb0015b4, 'bl GameFrame_loadTitleImg @0x442fc');
  assert.equal(u32(0x3ec28), 0xe1a00005, 'mov r0,r5 — park (return 0)');
  assert.equal(u32(0x442f4), 0x680, 'drawTitle literal: GOT slot 0x680 (_cGTitleImage)');
  assert.equal(u32(0x44314), 0xea001920, 'loadTitleImg tails Gbm_CreateGbmData @0x4a79c');
  assert.equal(P2BIN.subarray(0x860d0, 0x860d9).toString('latin1'), 'i/IMG_G_T', 'bank name @0x860d0');
  assert.deepEqual(ROP2_MINIMAP_FLOOR_BOUNDS, [6, 13, 20, 29, 36], 'art variant bounds (_iMapIdx @0x8d474 = 06 0d 14 1d 24)');
});

test('native words: the title wait blocks, both renders gate on bit 7, the escalator frees at 25', () => {
  assert.equal(u32(0x3ddec), 0xea00005f, 'tickMovie index-48 word -> 0x3df70');
  assert.equal(u32(0x3df74), 0xe5d33370, 'tickMovie case 48: ldrb [0x370]');
  assert.equal(u32(0x3df78), 0xe3130080, 'tst #0x80');
  assert.equal(u32(0x3df7c), 0x0affffd3, 'beq -> return 1 (blocked while non-negative)');
  assert.equal(u32(0x3fc14), 0xe3130080, 'EventMgr_Render: tst [0x370],#0x80');
  assert.equal(u32(0x3fc1c), 0xeb001048, 'bl GameFrame_drawTitle @0x43d44');
  assert.equal(u32(0x45894), 0xe3130080, 'GameFrame_Render tail: tst #0x80');
  assert.equal(u32(0x458a4), 0xeafff926, 'b GameFrame_drawTitle (idle frames too)');
  assert.equal(u32(0x43ddc), 0x03a08014, 'step 0 -> pct 20 (moveq r8,#0x14)');
  assert.equal(u32(0x43df0), 0x03a08028, 'step 1 -> pct 40 (moveq r8,#0x28)');
  assert.equal(u32(0x43dfc), 0xd3a0803c, 'steps 2..18 -> pct 60 (movle r8,#0x3c)');
  assert.equal(u32(0x43e04), 0xe3e08009, 'fade-out arm: mvn r8,#9 (r8 = step*-10-16)');
  assert.equal(u32(0x43e24), 0xe5c63370, 'terminate: strb -1,[0x370]');
  assert.equal(u32(0x43e68), 0x0a00007a, 'step 0 skips the card (beq -> increment)');
  assert.equal(u32(0x4405c), 0xe2833001, 'add r3,r3,#1');
  assert.equal(u32(0x44060), 0xe5c23370, 'strb [0x370] — +1 per rendered frame');
  assert.equal(u32(0x43e54), 0xebffbfae, 'bl DM_FillRectAlphaRGB (the fullscreen fade)');
  assert.equal(u32(0x442f8), 0x707070, 'band colour literal 0x707070');
});

test('native words: the card — bands, rules, art slide, title slide', () => {
  assert.equal(u32(0x43ee4), 0xe3a01006, 'Gbm_getGbm child 6 (the bands)');
  assert.equal(u32(0x4416c), 0xe3a01007, 'Gbm_getGbm child 7 (steps 2..7 centre)');
  assert.equal(u32(0x43f08), 0xe3a00010, 'top band flip 0x10 (plain)');
  assert.equal(u32(0x43f94), 0xe3a02004, 'bottom band flip 4 (V-mirror)');
  assert.equal(u32(0x43f18), 0xe3a02003, 'GM_DrawEffect blend 3 (multiply)');
  assert.equal(u32(0x43f1c), 0xe3a000ff, 'alpha byte 0xff');
  assert.equal(u32(0x43ed4), 0xe3a09011, 'anchor 0x11 (bands + floor art)');
  assert.equal(u32(0x441ac), 0xe3a01012, 'anchor 0x12 (child 7 centre)');
  assert.equal(u32(0x43e78), 0xe2433078, 'top band y = CY-0x78');
  assert.equal(u32(0x43e74), 0xe283c036, 'bottom band y = CY+0x36');
  assert.equal(u32(0x44080), 0xe2488056, 'rule gap = (W-0x56)>>1');
  assert.equal(u32(0x44088), 0xe243e823, 'art base = CY-0x23');
  assert.equal(u32(0x4408c), 0xe283c815, 'text base = CY+0x15');
  assert.equal(u32(0x44148), 0xe3530003, 'slide switch: cmp step,#3');
  assert.equal(u32(0x4414c), 0x908ff103, 'addls pc,pc,r3,lsl#2');
  assert.equal(u32(0x44240), 0xeb001877, 'bl Gbm_DrawGbmImg (floor art)');
  assert.equal(u32(0x44258), 0xeb0068e0, 'bl Map_drawMapTitle (white, anchor 1)');
});

/* ------------------------------------------------------- recorders/boot */

function makeRecorder({ pixels = true } = {}) {
  const loads = [];
  const fills = [];
  const draws = [];
  const xforms = [];
  const locks = [];
  const puts = [];
  const target = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '#000000', strokeStyle: '#000000', globalCompositeOperation: 'source-over',
    save() { xforms.push(['save']); },
    restore() { xforms.push(['restore']); },
    translate(x, y) { xforms.push(['translate', x, y]); },
    scale(x, y) { xforms.push(['scale', x, y]); },
    setTransform() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
    rect() {}, clip() {}, fill() {}, stroke() {}, clearRect() {}, strokeRect() {},
    fillRect(x, y, w, h) { fills.push({ x, y, w, h, style: String(target.fillStyle), alpha: target.globalAlpha }); },
    drawImage(img, ...args) { draws.push({ src: img?.src ?? null, w: img?.width ?? null, h: img?.height ?? null, args, alpha: target.globalAlpha }); },
    measureText(t) { return { width: String(t).length * 8 }; },
    fillText() {}, strokeText() {},
  };
  if (pixels) {
    target.getImageData = (x, y, w, h) => {
      locks.push([x, y, w, h]);
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    };
    target.putImageData = (img, x, y) => { puts.push([img?.width ?? null, img?.height ?? null, x, y]); };
    target.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) });
  } else {
    // Present-but-undefined: the proxy below must not fabricate pixel access
    // (the painters gate their exact leaves on typeof getImageData).
    target.getImageData = undefined;
    target.putImageData = undefined;
  }
  const ctx = new Proxy(target, {
    get(t, p) { return p in t ? t[p] : (() => {}); },
    set(t, p, v) { t[p] = v; return true; },
  });
  const renderer = {
    ctx,
    loadImage: async (src, format) => {
      const url = String(src);
      loads.push({ src: url, format: format ?? null });
      const d = GT_DIM.get(url) ?? { width: 8, height: 8 };
      const img = { __id: url, src: url, width: d.width, height: d.height };
      if (pixels) img.px = new Uint8ClampedArray(d.width * d.height * 4);
      return img;
    },
  };
  return { ctx, renderer, loads, fills, draws, xforms, locks, puts };
}

function stubDocument(ctx) {
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') throw new Error(`unexpected element ${tag}`);
      return { width: 0, height: 0, getContext: () => ctx };
    },
  };
}

async function bootPack2(rec) {
  stubDocument(rec.ctx);
  return createRoP2Boot({
    renderer: rec.renderer,
    href: 'http://localhost/?game=2',
    fetchJson: async (n) => readJson(path.join(ASSETS, n)),
    setStatus() {},
  });
}

/** Play forward until the op48 title wait (dialogue/select/popup answered). */
function driveToTitle(session, cap = 20000) {
  const inputs = { dialogue: 0, select: [], popup: [] };
  for (let n = 0; n < cap; n += 1) {
    if (session.wait === 'title') return inputs;
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { inputs.dialogue += 1; session.advanceDialogue(); } else if (session.wait === 'select') { inputs.select.push(session.select.selected); session.respondSelect(0); } else if (session.wait === 'popup') { inputs.popup.push(session.popup.type); session.dismissPopup(); } else if ((session.wait === null || session.wait === undefined) && !session.busy) break;
    else session.tick(50);
  }
  assert.equal(session.wait, 'title', 'the drive reaches the op48 title wait');
  return inputs;
}

function drainTitle(session) {
  for (let n = 0; n < 120 && (session.wait === 'title' || session.busy); n += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
}

const gtLoads = (rec) => rec.loads.map((l) => gtChildOfLoad(l.src)).filter((c) => c >= 0).sort((a, b) => a - b);
const whiteDotsIn = (rec, y0, y1) => {
  const out = [];
  for (const f of rec.fills) {
    if (f.h !== 1 || f.w < 1 || f.w > 16 || f.style !== '#ffffff' || f.y < y0 || f.y >= y1) continue;
    for (let dx = 0; dx < f.w; dx += 1) out.push({ ...f, x: f.x + dx, w: 1 });
  }
  return out;
};

/* ------------------------------------------------------- the opening site */

test('op48 opening banner: step 0 paints only the 20% fade, step 1 the card + room name', async () => {
  const rec = makeRecorder();
  const boot = await bootPack2(rec);
  boot.enterScene(boot.pack2.scenario.firstSceneId);
  const s = boot.session;
  const inputs = driveToTitle(s);
  assert.equal(s.mapId, 0, 'opening scene/map 0 (op48 at chunk 1 offset 12)');
  assert.equal(inputs.dialogue, 49, 'the 49 opening dialogue parks');
  assert.deepEqual(inputs.select, [0], 'row 0');
  assert.deepEqual(inputs.popup, [3, 3, 2], 'popup states dismissed');
  assert.equal(s.game.titleBannerStep, 0);
  const shippedTitle = boot.content.roomTitleByMap.get(0).name;
  assert.equal(shippedTitle, '오래된 식당', 'shipped room-0 title');

  rec.loads.length = 0; rec.fills.length = 0; rec.draws.length = 0;
  const r0 = await boot.renderRoom();
  assert.ok(r0.order.includes('title'), `order carries the banner (${r0.order.join(',')})`);
  assert.equal(r0.order[r0.order.length - 1], 'title', 'banner paints last (native @0x3fc0c, ptone/mosaic off)');
  assert.equal(r0.title.step, 0);
  assert.equal(r0.title.variant, 0, 'b7 0 -> floor 0 -> G_T child 0');
  assert.equal(r0.title.roomTitle, '오래된 식당');
  assert.deepEqual(gtLoads(rec), [], 'step 0 stages no art (@0x43e68 beq skips the card)');
  assert.deepEqual(whiteDotsIn(rec, 200, 232), [], 'step 0 draws no title text');
  const fills0 = r0.title.images.filter((im) => im.kind === 'fill');
  assert.equal(fills0.length, 1, 'step 0 is exactly the fullscreen fade');
  assert.deepEqual([fills0[0].x, fills0[0].y, fills0[0].w, fills0[0].h], [0, 0, 240, 400]);
  assert.equal(fills0[0].pct, 20, 'step-0 percent (@0x43ddc moveq r8,#0x14)');
  assert.equal(fills0[0].color, 0);

  s.tick(50);
  assert.equal(s.game.titleBannerStep, 1);
  rec.loads.length = 0; rec.fills.length = 0; rec.draws.length = 0;
  const r1 = await boot.renderRoom();
  assert.equal(r1.title.step, 1);
  assert.deepEqual(gtLoads(rec), [0, 6], 'step 1 stages the floor art + the bands (child 7 joins at step 2)');
  assert.equal(r1.title.roomTitle, '오래된 식당');
  const art1 = r1.title.images.find((im) => im.kind === 'gbm');
  assert.equal(art1.child, 0);
  assert.deepEqual([art1.x, art1.y, art1.anchor], [120 - (23 >> 1), 172, 0x11], 'child 0 (23x19) centred at (120,172)');
  const bands1 = r1.title.images.filter((im) => im.kind === 'effect');
  assert.deepEqual(bands1.map((b) => [b.child, b.flip, b.blend, b.alpha255]), [[6, 0x10, 3, 0xff], [6, 4, 3, 0xff]], 'top plain / bottom V-mirror, blend 3 multiply, alpha 0xff');
  assert.deepEqual([bands1[0].x, bands1[0].y], [0, 80], 'top band (240x84) at (120,80) anchor 0x11');
  assert.deepEqual([bands1[1].x, bands1[1].y], [0, 254], 'bottom band at (120,254) anchor 0x11');
  const rules1 = r1.title.images.filter((im) => im.kind === 'fill' && im.color === 0x707070);
  assert.deepEqual(rules1.map((r) => [r.x, r.y, r.w, r.h, r.pct]),
    [[0, 200, 77, 1, 60], [163, 200, 77, 1, 60], [77, 198, 1, 5, 60], [162, 198, 1, 5, 60]],
    'the four 0x707070 rules at band pct 60 (step 1 @0x4404c)');
  const dots = whiteDotsIn(rec, 215, 231);
  assert.ok(dots.length > 0, 'the white room title lands on the text row (y 215)');
  const xs = dots.map((d) => d.x);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  assert.ok(Math.abs(cx - 120) <= 2, `title centred on x=120 (span centre ${cx})`);
  assert.deepEqual(r1.title.missing, [], 'nothing missing on shipped assets');
});

/* ------------------------------------------------------- map-entry sites */

test('op48 map-entry banner: scene 52 paints floor-2 art + its own room title', async () => {
  const rec = makeRecorder();
  const boot = await bootPack2(rec);
  boot.enterScene(52);
  const s = boot.session;
  driveToTitle(s);
  assert.equal(s.mapId, 52);
  assert.equal(s.game.titleBannerStep, 0);
  const scene = boot.pack2.scenario.byScene.get(52);
  assert.equal(scene.roomId, 22);
  assert.equal(scene.header.b7, 20, 'miniMapIdx 20 -> floor 2');
  const shippedTitle = boot.content.roomTitleByMap.get(22).name;
  assert.ok(typeof shippedTitle === 'string' && shippedTitle.length > 0);

  s.tick(50);
  rec.loads.length = 0; rec.fills.length = 0; rec.draws.length = 0;
  const r1 = await boot.renderRoom();
  assert.ok(r1.order.includes('title'));
  assert.equal(r1.title.step, 1);
  assert.equal(r1.title.variant, 2, 'first bound >= 20 is 20 -> index 2');
  assert.ok(gtLoads(rec).includes(2), `G_T child 2 staged (${gtLoads(rec).join(',')})`);
  assert.ok(!gtLoads(rec).includes(0), 'no opening art on another floor');
  assert.equal(r1.title.roomTitle, shippedTitle);
  const text = r1.title.images.find((im) => im.kind === 'text');
  assert.equal(text.text, shippedTitle);
  assert.deepEqual([text.x, text.y, text.anchor], [120, 215, 1], 'centred title at (120,215) on step 1');
  assert.ok(whiteDotsIn(rec, 215, 231).length > 0, 'the room-22 title reaches the canvas');
});

test('op48 banner variants: b7 picks the G_T floor child 1..5 across map entries', async () => {
  const rec = makeRecorder();
  const boot = await bootPack2(rec);
  const s = boot.session;
  for (const [sceneId, want] of [[16, 1], [52, 2], [70, 3], [90, 4], [126, 5]]) {
    boot.enterScene(sceneId);
    driveToTitle(s);
    s.tick(50);
    rec.loads.length = 0;
    const r = await boot.renderRoom();
    const scene = boot.pack2.scenario.byScene.get(sceneId);
    assert.equal(r.title.variant, want, `scene ${sceneId} (b7 ${scene.header.b7}) -> child ${want}`);
    assert.ok(gtLoads(rec).includes(want), `scene ${sceneId} stages G_T child ${want}`);
    assert.equal(r.title.roomTitle, boot.content.roomTitleByMap.get(scene.roomId).name, `scene ${sceneId} titles room ${scene.roomId}`);
    drainTitle(s);
    assert.equal(s.game.titleBannerStep, -1, `scene ${sceneId} banner released`);
  }
});

/* ------------------------------------------------------------- the timing */

test('op48 banner timing: 25 painted steps, card arms, then release', async () => {
  const rec = makeRecorder();
  const boot = await bootPack2(rec);
  boot.enterScene(52);
  const s = boot.session;
  driveToTitle(s);
  const fade = [20, 40, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 50, 40, 30, 20, 10, 0];
  for (let step = 0; step <= 24; step += 1) {
    assert.equal(s.game.titleBannerStep, step, `VM holds step ${step}`);
    const r = await boot.renderRoom();
    assert.ok(r.order.includes('title'), `step ${step} paints the banner`);
    const fills = r.title.images.filter((im) => im.kind === 'fill' && im.color === 0);
    assert.equal(fills.length, 1, `step ${step}: one fullscreen fade`);
    assert.equal(fills[0].pct, fade[step], `step ${step}: fade pct ${fade[step]}`);
    const card = r.title.images.some((im) => im.kind === 'gbm');
    assert.equal(card, step >= 1 && step <= 13, `step ${step}: card ${step >= 1 && step <= 13 ? 'on' : 'off'} (@0x44054 ble)`);
    const centre = r.title.images.some((im) => im.kind === 'effect' && im.child === 7);
    assert.equal(centre, step >= 2 && step <= 7, `step ${step}: child-7 ${step >= 2 && step <= 7 ? 'on' : 'off'} (@0x44018 bls)`);
    // S04-10: GameFrame_drawTitle @0x43d44 draws child 6 bands on steps 1..24
    const bands = r.title.images.filter((im) => im.kind === 'effect' && im.child === 6);
    assert.equal(bands.length, step >= 1 && step <= 24 ? 2 : 0, `step ${step}: child-6 bands ${step >= 1 && step <= 24 ? 'on' : 'off'} (S04-10 @0x43f74/@0x44004)`);
    if (step === 1 || step === 12) {
      const rules = r.title.images.filter((im) => im.kind === 'fill' && im.color === 0x707070);
      assert.ok(rules.length === 4 && rules.every((q) => q.pct === 60), `step ${step}: band pct 60`);
    }
    if (step === 13) {
      const rules = r.title.images.filter((im) => im.kind === 'fill' && im.color === 0x707070);
      assert.ok(rules.length === 4 && rules.every((q) => q.pct === 40), 'step 13: band pct 40 (@0x44034)');
    }
    if (step === 5) {
      const rules = r.title.images.filter((im) => im.kind === 'fill' && im.color === 0x707070);
      assert.ok(rules.length === 4 && rules.every((q) => q.pct === 100), 'mid-run: band pct 100');
    }
    s.tick(50);
  }
  assert.equal(s.game.titleBannerStep, -1, 'step 25 frees (strb -1 @0x43e24)');
  // [S01-04] Native tickMovie @0x3df70 tests the step BEFORE drawTitle;
  // step 25's drawTitle frees the banner but tickMovie already reported busy.
  // The wait clears on the NEXT frame (frame 26), matching native frame count.
  assert.equal(s.wait, 'title', 'step 25 frees but tickMovie still busy on that frame');
  s.tick(50);
  assert.equal(s.wait, null, 'frame 26 releases (tickMovie sees 0xff high bit @0x3df78)');
  const r = await boot.renderRoom();
  assert.ok(!r.order.includes('title'), 'no banner once released');
  assert.equal(r.title, null);
});

/* -------------------------------------------------- plan/painter unit pins */

test('banner plan: gates, percent arms, slides and live-lcd geometry', () => {
  assert.equal(ROP2_TITLE_BANNER.record, 'i/IMG_G_T');
  for (const bad of [-1, 25, 26, null, 1.5]) assert.deepEqual(describeRoP2TitleBannerDraw({ step: bad }), [], `step ${String(bad)} -> no ops`);
  const pct = [20, 40, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 50, 40, 30, 20, 10, 0];
  pct.forEach((p, step) => assert.equal(rop2TitleBannerPct(step), p, `fade pct step ${step}`));
  assert.equal(rop2TitleBannerPct(25), null, 'step 25 terminates (no paint)');
  for (const step of [0, 13]) assert.equal(rop2TitleBandPct(step), 40, `band pct step ${step}`);
  for (const step of [1, 12]) assert.equal(rop2TitleBandPct(step), 60, `band pct step ${step}`);
  for (const step of [2, 7, 11]) assert.equal(rop2TitleBandPct(step), 100, `band pct step ${step}`);
  assert.deepEqual([1, 2, 3, 4, 13].map((st) => [rop2TitleArtY(st, 200), rop2TitleTextY(st, 200)]),
    [[172, 215], [176, 210], [178, 208], [179, 207], [179, 207]], 'art/text slides (jump table @0x44150)');
  const ops0 = describeRoP2TitleBannerDraw({ step: 0 });
  assert.equal(ops0.length, 1, 'step 0 is the fade alone');
  assert.deepEqual(
    { kind: ops0[0].kind, x: ops0[0].x, y: ops0[0].y, w: ops0[0].w, h: ops0[0].h, pct: ops0[0].pct, color: ops0[0].color },
    { kind: 'fill', x: 0, y: 0, w: 240, h: 400, pct: 20, color: 0 });
  const ops1 = describeRoP2TitleBannerDraw({ step: 1, miniMapIdx: 20, roomTitle: 't' });
  assert.deepEqual(ops1.map((o) => o.kind), ['fill', 'effect', 'effect', 'fill', 'fill', 'fill', 'fill', 'gbm', 'text'], 'step-1 op order (native call order)');
  assert.equal(ops1.find((o) => o.kind === 'gbm').child, 2, 'miniMapIdx 20 -> floor 2');
  assert.equal(describeRoP2TitleBannerDraw({ step: 1, miniMapIdx: -1, roomTitle: 't' }).find((o) => o.kind === 'gbm').child, 0, 'negative idx -> floor 0');
  assert.equal(describeRoP2TitleBannerDraw({ step: 1, miniMapIdx: 44, roomTitle: 't' }).find((o) => o.kind === 'gbm').child, 5, 'idx 44 -> floor 5');
  assert.ok(!describeRoP2TitleBannerDraw({ step: 1, roomTitle: null }).some((o) => o.kind === 'text'), 'no text without a title (never invented)');
  const ops2 = describeRoP2TitleBannerDraw({ step: 2, miniMapIdx: 0, roomTitle: 't' });
  assert.ok(ops2.some((o) => o.kind === 'effect' && o.child === 7), 'child 7 joins at step 2');
  const ops8 = describeRoP2TitleBannerDraw({ step: 8, miniMapIdx: 0, roomTitle: 't' });
  assert.ok(!ops8.some((o) => o.kind === 'effect' && o.child === 7), 'child 7 leaves after step 7');
  const ops14 = describeRoP2TitleBannerDraw({ step: 14, miniMapIdx: 0, roomTitle: 't' });
  // S04-10: GameFrame_drawTitle @0x43d44 draws child 6 image bands at @0x43f74/@0x44004
  // for all nonzero steps 1..24 before the step <= 13 card test @0x44050.
  assert.deepEqual(ops14.map((o) => o.kind), ['fill', 'effect', 'effect'], 'steps 14..24 retain child 6 image bands');
  const live = describeRoP2TitleBannerDraw({ step: 1, miniMapIdx: 0, roomTitle: 't', lcd: { W: 200, H: 300 } });
  const art = live.find((o) => o.kind === 'gbm');
  assert.deepEqual([art.x, art.y], [100, 150 - 28], 'CX/CY derive from the live LCD (never baked)');
  const rules = live.filter((o) => o.kind === 'fill' && o.color === 0x707070);
  assert.deepEqual([rules[0].x, rules[0].y, rules[0].w, rules[0].h], [0, 150, (200 - 86) >> 1, 1], 'rule gap derives from W');
});

test('banner paint: recorder lane draws bands/art/rules/text, audits gaps', () => {
  const rec = makeRecorder({ pixels: false });
  stubDocument(rec.ctx);
  const bank = GT_SRC.map((src) => {
    const d = GT_DIM.get(src);
    return { src, width: d.width, height: d.height };
  });
  const seen = [];
  const font = {
    font: { drawGlyph(ctx, ch, x, y, color) { seen.push([ch, x, y, color]); } },
    layout: (text, opts) => ({ pages: [{ pageIndex: 0, lines: [{ items: [...text].map((char, i) => ({ char, drawX: i * 16, x: i * 16, advance: 16, color: opts?.defaultColor ?? '#ffffff' })), width: text.length * 16, lineIndex: 0 }] }] }),
    drawPage: (ctx, f, page, ox, oy) => {
      let drawn = 0;
      for (const line of page.lines) for (const it of line.items) { f.drawGlyph(ctx, it.char, ox + it.drawX, oy, it.color); drawn += 1; }
      return drawn;
    },
  };
  const out = paintRoP2TitleBanner(rec.ctx, describeRoP2TitleBannerDraw({ step: 2, miniMapIdx: 20, roomTitle: 'AB' }), { banks: { 'i/IMG_G_T': bank }, font });
  assert.deepEqual(out.missing, [], 'shipped bank + font: nothing missing');
  assert.ok(out.painted > 0);
  const full = rec.fills.find((f) => f.w === 240 && f.h === 400);
  assert.ok(full, 'the fullscreen fade reaches the canvas');
  assert.equal(full.alpha, 0.6, 'step-2 fade pct 60');
  assert.ok(rec.fills.some((f) => f.w === 77 && f.h === 1 && f.y === 200), 'the rules reach the canvas');
  const artDraw = rec.draws.find((d) => d.w === 23 && d.h === 19);
  assert.ok(artDraw, 'the 23x19 floor art draws');
  assert.deepEqual(artDraw.args, [109, 176], 'centred at (120,176) anchor 0x11 on step 2');
  assert.ok(rec.xforms.some((x) => x[0] === 'scale' && x[1] === 1 && x[2] === -1), 'the bottom band V-mirrors (flip 4)');
  assert.equal(seen.map((g) => g[0]).join(''), 'AB', 'the title glyphs draw');
  assert.ok(seen.every((g) => g[2] === 210 && g[3] === '#ffffff'), 'white, on the step-2 text row (y 210)');

  const rec2 = makeRecorder({ pixels: false });
  stubDocument(rec2.ctx);
  const thin = bank.slice();
  delete thin[7];
  const out2 = paintRoP2TitleBanner(rec2.ctx, describeRoP2TitleBannerDraw({ step: 2, miniMapIdx: 0, roomTitle: 't' }), { banks: { 'i/IMG_G_T': thin }, font: null });
  assert.ok(out2.missing.includes('i/IMG_G_T[7]'), 'a missing child is named, never remapped');
  assert.ok(out2.missing.includes('font'), 'a missing font is named');
  assert.ok(out2.painted > 0, 'the resolvable ops still paint');
});

test('banner paint: pixel lane runs the exact 565 leaves without throwing', () => {
  const rec = makeRecorder({ pixels: true });
  stubDocument(rec.ctx);
  const bank = GT_SRC.map((src) => {
    const d = GT_DIM.get(src);
    return { src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
  });
  const out = paintRoP2TitleBanner(rec.ctx, describeRoP2TitleBannerDraw({ step: 1, miniMapIdx: 0, roomTitle: 't' }), { banks: { 'i/IMG_G_T': bank }, font: null });
  assert.ok(out.missing.includes('font'));
  assert.ok(rec.puts.length > 0, 'the exact leaves commit pixels');
  assert.ok(out.painted > 0);
});

/* ------------------------------------------------------- the host pump arm */

test('banner pump: the title wait repaints every slice like a screenFx wait', () => {
  const frameLoop = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'host', 'frame-loop.js'), 'utf8');
  const start = frameLoop.indexOf('function syncRop2SurfaceTransitions(c)');
  assert.ok(start > 0, 'the pack-2 transition pump exists');
  const body = frameLoop.slice(start, frameLoop.indexOf('function classifyRop2Transition(', start));
  assert.ok(body.length > 0);
  assert.match(body, /if \(snap\.wait === 'screenFx' \|\| snap\.wait === 'title'\) \{/,
    'same-wait title frames repaint every slice (drawTitle steps per RENDERED frame @0x44060)');
  assert.match(
    frameLoop,
    /function finishRop2IdleSliceRepaint\(c, ctx\)[\s\S]*?if \(snapObj\.wait === 'screenFx' \|\| snapObj\.wait === 'title' \|\| idleQueued\) return;[\s\S]*?const needActionRepaint = \(isAdvanced \|\| isSituMoved \|\| isTimerPolled \|\| isDelivered\) && !prevYield;[\s\S]*?finishRop2IdleSliceRepaint\(c, \{[\s\S]*?isAdvanced: frameProcess\.advanced,[\s\S]*?isSituMoved: frameProcess\.situMoved,[\s\S]*?isTimerPolled: timerPolled,[\s\S]*?snapObj: animSnap/,
    'the cell-move arm skips title (the transition arm already repaints — no duplicate)',
  );
});

/* ------------------------------------------- S09-01: HF_GetWidth2 centring */

// S09-01: GameFrame_drawTitle @0x43d44 (0x44248..0x44258) calls
// Map_drawMapTitle(1, CX, textY, anchor=1) @0x5e5e0 (0x5e604..0x5e634), which
// delegates to ItemData_DrawTextAnchor @0x56858 -> HF_DrawItemTextAnchorH2
// @0x544b8. Its anchor==1 arm (@0x547c4..0x547e8) computes startX = x -
// (int16(HF_GetWidth2) >> 1), where HF_GetWidth2 @0x523cc initialises width to
// 1 (@0x523fc mov sl,#1) before adding 11/6 per Korean/ASCII glyph.
test('S09-01: banner room-title centring uses HF_GetWidth2 inclusive width (initial 1 + advances)', async () => {
  assert.equal(u32(0x5e634), 0xebffe087, 'Map_drawMapTitle @0x5e634 -> bl ItemData_DrawTextAnchor @0x56858');
  assert.equal(u32(0x568c4), 0xebfff6fb, 'ItemData_DrawTextAnchor @0x568c4 -> bl HF_DrawItemTextAnchorH2 @0x544b8');
  assert.equal(u32(0x547d4), 0xebfff6fc, 'HF_DrawItemTextAnchorH2 anchor 1 @0x547d4 -> bl HF_GetWidth2 @0x523cc');
  assert.equal(u32(0x547e0), 0xe04208c0, 'HF_DrawItemTextAnchorH2 @0x547e0 -> sub r0,r2,r0,asr #17');
  assert.equal(u32(0x523fc), 0xe3a0a001, 'HF_GetWidth2 @0x523fc -> mov sl,#1 (initial 1)');

  const rec = makeRecorder();
  const boot = await bootPack2(rec);
  boot.enterScene(boot.pack2.scenario.firstSceneId);
  driveToTitle(boot.session);
  boot.session.tick(50);
  rec.fills.length = 0;
  const r1 = await boot.renderRoom();
  const textOp = r1.title.images.find((im) => im.kind === 'text');
  assert.equal(textOp.text, '오래된 식당');
  assert.equal(rop2HfGetWidth('오래된 식당'), 62, '5 Korean (55) + 1 ASCII space (6) + initial 1 = 62');
  assert.equal(textOp.left, 89, '120 - (62 >> 1) = 89 (not 90 from advance sum 61)');
  const dots = whiteDotsIn(rec, 215, 231);
  const xs = dots.map((d) => d.x);
  assert.equal(Math.min(...xs), 90, 'room-0 leftmost white glyph ink pixel x');
  assert.equal(Math.max(...xs), 148, 'room-0 rightmost white glyph ink pixel x');

  const content = readJson(path.join(ASSETS, 'content.json'));
  const bitmapFont = createBitmapFont(readJson(path.join(ASSETS, 'font-glyphs.json')));
  const font = { font: bitmapFont, layout: layoutRoP2Text, drawPage: drawRoP2Page };
  const bank = GT_SRC.map((src) => {
    const d = GT_DIM.get(src);
    return { src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
  });
  let oddCount = 0;
  for (const rt of content.roomTitles) {
    const hfW = rop2HfGetWidth(rt.name);
    if ((hfW - 1) % 2 === 1) oddCount += 1;
    const ops = describeRoP2TitleBannerDraw({ step: 4, miniMapIdx: 0, roomTitle: rt.name });
    const out = paintRoP2TitleBanner(rec.ctx, ops, { banks: { 'i/IMG_G_T': bank }, font });
    const paintedText = out.images.find((im) => im.kind === 'text');
    assert.equal(paintedText.left, 120 - (hfW >> 1), `room ${rt.id} (${rt.name}) origin x`);
  }
  assert.equal(oddCount, 20, '20 of 47 shipped room names have odd advance sums');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
