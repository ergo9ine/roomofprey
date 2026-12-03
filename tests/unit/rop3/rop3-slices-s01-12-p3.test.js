// Consolidated unit suite (15 source files): tests/unit/rop3/rop3-slices-s01-12-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { createRoP3AudioAdapter } from '../../../src/packs/rop3/core/audio-policy.js';
import { createRoP3Boot } from '../../../src/packs/rop3/core/boot.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/core/patches/policy.js';
import { createRoP3PlayClock, incTimeLCntRoP3, playtimeAdvanceRoP3, playtimePauseRoP3, playtimeStartRoP3 } from '../../../src/packs/rop3/core/saves.js';
import { paintRoP3HfPage, paintRoP3HfText } from '../../../src/packs/rop3/render/mainmenu.js';
import { drawRoP3Page, layoutRoP3Text } from '../../../src/packs/rop3/render/text.js';
import { createRoP3RunDriver, createRoP3TitleAdapter } from '../../../src/packs/rop3/ui/index.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { bootPack3 as __imp_0_bootPack3 } from '../../helpers/rop3-boot-fixture.js';
import { reachPregameLeaf } from '../../helpers/rop3-s07-pregame-route.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm, { runInNewContext } from 'node:vm';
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

// --- tests/rop3-s07-r2-02-title-menu-handoff.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-r2-02-title-menu-handoff", async () => {
/** S07-R2-02: Leaving Title enables MainMenu and restarts its BGM before LoadFrame_Process.
 *
 * Native evidence:
 * - Title_goNextState @ 0x3fedc:
 *   0x3fee0 bl Title_Finalize (0x3fe88..0x3fec4: image and sprite frees only; no audio release/play).
 *   0x3ff10..0x3ff18: sets loadWhat = 5.
 * - LoadFrame_SetElementFunc @ 0x6d6f4:
 *   0x6d704 loads GOT+0x3c0 = MainFrame_NullKey and installs it for both key slots at 0x6d730.
 *   Installs MainFrame_NullPoint for touch slots.
 * - LoadFrame_Process @ 0x6d8cc -> LoadFrame_Finalize @ 0x6d7e0:
 *   When loadWhat == 5 (0x6d858..0x6d864):
 *     0x6d85c bl MainMenu_OnMsgOpen(1) @ 0x712e0 (installs MainMenu element callbacks).
 *     0x6d864 bl SM_PlayBg(1) @ 0x8a564 (reloads and plays BGM clip 0).
 *     0x6d86c mvn r2, #0 (-1)
 *     0x6d874 str r2, [r3] (clears loadWhat to -1).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));

async function createHarness() {
  const base = path.join(ROOT, 'public', 'assets3');
  assert.ok(fs.existsSync(path.join(base, 'manifest.json')), 'assets3 must be staged');
  const fetchJson = async (n) => JSON.parse(fs.readFileSync(path.join(base, n), 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(path.join(base, 'manifest.json'), 'utf8'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle]); },
    drawImage(img, x, y) { ops.push(['drawImage', img.__id ?? 'unknown', x, y]); },
    fillText(text, x, y) { ops.push(['fillText', text, x, y, this.fillStyle]); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  const renderer = {
    ctx,
    ops,
    createBitmapFont() { return null; },
    getCanvas() { return ctx; },
    async loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };

  const canvasEl = { dataset: {} };
  const audioIntents = [];
  const baseAudio = createRoP3AudioAdapter(canvasEl, () => ({
    play() {}, pause() {}, load() {}, addEventListener() {}, removeEventListener() {},
  }), async () => new ArrayBuffer(0));

  const audioAdapter = {
    ...baseAudio,
    handle(event) {
      audioIntents.push(event);
      return baseAudio.handle(event);
    },
  };

  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', splash: true,
  });

  let rop3TitleObserved = null;
  const rop3Host = { audio: audioAdapter };
  const canvas = canvasEl;
  const titleOnPhase = (phase, opts) => {
    const prev = rop3TitleObserved;
    rop3TitleObserved = String(phase);
    canvas.dataset.rop3TitlePhase = String(phase);
    if (phase === 'title') { canvas.dataset.rop3State = 'title'; canvas.dataset.rop3VmState = 'title'; }
    try {
      if (phase === 'menu' && prev !== 'start-cancel' && opts?.silent !== true) rop3Host.audio.handle({ type: 'menu', menu: 'main', phase: 'open' });
      else if (phase === 'start') rop3Host.audio.handle({ type: 'menu', menu: 'start', phase: 'open' });
      else if (phase === 'start-cancel') rop3Host.audio.handle({ type: 'menu', menu: 'start', phase: 'cancel' });
    } catch (error) {
      canvas.dataset.rop3AudioDrainError = String(error?.message ?? error);
    }
  };

  const hostSession = {
    titleOnPhase: (phase, opts) => titleOnPhase(phase, opts),
    titleHasSave: () => false,
    titleActivate: () => {},
  };

  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const nativeMatch = appSrc.match(/titleNative:\s*\{([\s\S]*?)\n\s{6}\},/);
  assert.ok(nativeMatch, 'titleNative must be present in src/app.js');
  const makeTitleNative = new Function(
    'rop3', 'rop3Host', 'canvas', 'rop3OptionCells',
    `return { ${nativeMatch[1]} };`
  );
  const titleNative = makeTitleNative(boot, rop3Host, canvas, () => []);

  const title = createRoP3TitleAdapter({
    canvas: canvasEl,
    session: hostSession,
    titleNative,
    touch: () => ({}),
    content: () => ({ textBanks: {} }),
    assets: () => null,
  });

  return { boot, audioAdapter, audioIntents, canvasEl, hostSession, titleNative, title };
}

test('S07-R2-02: Leaving Title installs LoadFrame(5), keys are inert until Process, and menu BGM starts at Process', async () => {
  const { boot, audioIntents, canvasEl, title } = await createHarness();

  title.mount();

  // Fast-forward through splash (111 frames)
  while (boot.splashPhase() !== null) {
    boot.stepMainFrame();
    await title.tick();
  }

  // First non-splash frame enters Title and starts title BGM
  boot.stepMainFrame();
  await title.tick();
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'title', 'mounted at title');
  assert.equal(
    audioIntents.filter((e) => e.type === 'title' && e.phase === 'enter').length,
    1,
    'title BGM entered'
  );
  assert.equal(
    audioIntents.filter((e) => e.type === 'menu' && e.phase === 'open').length,
    0,
    'main menu BGM not started yet'
  );

  // 1st OK: mot 0 -> mot 1
  const k1 = title.handleKey('OK');
  assert.equal(k1, 'title-key');
  assert.equal(boot.titleStatus().motion, 1);
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'title');

  // 2nd OK: mot 1 -> mot 5
  const k2 = title.handleKey('OK');
  assert.equal(k2, 'title-key');
  assert.equal(boot.titleStatus().motion, 5);
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'title');

  // 3rd OK: mot 5 -> goNext (Title_goNextState @ 0x3fedc) installs LoadFrame(5) (NullKey @ 0x6d704)
  const k3 = title.handleKey('OK');
  assert.equal(k3, 'loader', '3rd OK installs LoadFrame NullKey');
  assert.equal(boot.titleStatus().loadWhat, 5, 'loadWhat is 5');
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'title', 'phase must NOT be menu before Process');
  assert.equal(
    audioIntents.filter((e) => e.type === 'title' && e.phase === 'exit').length,
    0,
    'Title_Finalize does not release BGM'
  );
  assert.equal(
    audioIntents.filter((e) => e.type === 'menu' && e.phase === 'open').length,
    0,
    'MainMenu BGM must NOT start before Process'
  );

  // 4th OK before the next frame: handled by MainFrame_NullKey (ignored)
  const k4 = title.handleKey('OK');
  assert.equal(k4, 'loader', '4th OK is swallowed by NullKey');
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'title', 'phase must still be title/inert');

  // Now the scheduled frame tick arrives: LoadFrame_Process @ 0x6d8cc -> LoadFrame_Finalize @ 0x6d7e0
  boot.stepMainFrame();
  await title.tick();
  assert.equal(boot.titleStatus().loadWhat, -1, 'LoadFrame finalized loadWhat to -1');
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'menu', 'phase transitions to menu on Process');
  assert.equal(
    audioIntents.filter((e) => e.type === 'menu' && e.phase === 'open').length,
    1,
    'MainMenu BGM starts only on Process'
  );

  // 5th OK: now processed by MainMenu_KeyPressed, opens StartMenu
  const k5 = title.handleKey('OK');
  assert.equal(k5, 'activate-start-menu');
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'start', '5th OK opens StartMenu');
});

test('S07-R2-02: Motion 5 animation completion defers MainMenu BGM and menu phase to the next Process', async () => {
  const { boot, audioIntents, canvasEl, title } = await createHarness();

  title.mount();

  // Fast-forward through splash
  while (boot.splashPhase() !== null) {
    boot.stepMainFrame();
    await title.tick();
  }

  // First non-splash frame
  boot.stepMainFrame();
  await title.tick();
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'title');

  // Press OK to reach motion 5
  title.handleKey('OK'); // mot 0 -> 1
  title.handleKey('OK'); // mot 1 -> 5
  assert.equal(boot.titleStatus().motion, 5);

  // Step frames until motion 5 overruns
  let overrunFrame = 0;
  for (let i = 0; i < 100; i += 1) {
    boot.stepMainFrame();
    await title.tick();
    if (boot.titleStatus().loadWhat === 5) {
      overrunFrame = i;
      break;
    }
  }
  assert.ok(overrunFrame > 0, 'motion 5 overrun was detected');

  // On the exact frame motion 5 overran:
  // Title frame was painted, loadWhat was set to 5, but menu phase and menu BGM must NOT have fired yet!
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'title', 'phase remains title on the overrun frame');
  assert.equal(
    audioIntents.filter((e) => e.type === 'menu' && e.phase === 'open').length,
    0,
    'menu BGM must NOT restart at the end of the title frame'
  );

  // Next frame: LoadFrame_Process runs, finalizes to menu, starts menu BGM
  boot.stepMainFrame();
  await title.tick();
  assert.equal(boot.titleStatus().loadWhat, -1, 'loadWhat finalized');
  assert.equal(canvasEl.dataset.rop3TitlePhase, 'menu', 'phase becomes menu on next Process');
  assert.equal(
    audioIntents.filter((e) => e.type === 'menu' && e.phase === 'open').length,
    1,
    'menu BGM starts on next Process'
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-r2-03-pregame-async-cadence.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-r2-03-pregame-async-cadence", async () => {
/** S07-R2-03: Pending pre-game paints admit extra MainFrame ticks and change animation cadence.
 *
 * Native evidence:
 * - timerCB @ 0x7ea48:
 *   0x7ea64 stamps frame start, 0x7ea68 calls MainFrame_Process once (counter = old + 1),
 *   0x7ea6c synchronously calls MainFrame_Render, 0x7ea98 flushes, and only the tail
 *   0x7eaa4..0x7eaac re-arms through MyTimer_setTimerAfterPaint based on actual completion.
 *   No second Process is admitted while a resource load/paint is still executing.
 * - Title_Render @ 0x3ff88:
 *   0x401b8..0x401e8 reads that frame's MainFrame counter and advances both cells only on even counters.
 *   Consequently the first two title draws paint cell 0, with stored cells 0 then 1.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));

test('S07-R2-03: Title_Render advances cells only on even counters; pre-game slice busy prevents extra Process ticks', async () => {
  const base = path.join(ROOT, 'public', 'assets3');
  assert.ok(fs.existsSync(path.join(base, 'manifest.json')), 'assets3 must be staged');
  const fetchJson = async (n) => JSON.parse(fs.readFileSync(path.join(base, n), 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(path.join(base, 'manifest.json'), 'utf8'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));

  let delayTitleImages = false;
  let resolveDelayedImages = null;
  const delayedPromise = new Promise((resolve) => { resolveDelayedImages = resolve; });

  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    drawImage() {},
    fillText() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
  };
  const renderer = {
    ctx,
    ops: [],
    createBitmapFont() { return null; },
    getCanvas() { return ctx; },
    async loadImage(src) {
      if (delayTitleImages && src.includes('MGR_TITLE')) {
        await delayedPromise;
      }
      const d = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };

  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', splash: true,
  });

  // Fast-forward through splash
  while (boot.splashPhase() !== null) {
    boot.stepMainFrame();
    await boot.paintTitle();
  }

  // Now at the boundary into the first Title frame.
  // In native, EAFrame_Finalize @0x4095c zeroes the counter, and the first timerCB
  // stepMainFrame increments it to 1.
  assert.equal(boot.splashPhase(), null, 'splash complete');

  // Enable delay on title image load to simulate cold-cache decode latency
  delayTitleImages = true;

  // Frame 1: start the slice
  // In native order: stepMainFrame() advances counter 0 -> 1.
  const c1 = boot.stepMainFrame();
  assert.equal(c1, 1, 'first title frame counter is 1');

  // Start painting the title (which will await delayed images)
  const paintPromise1 = boot.paintTitle();

  // Simulate a host slice controller enforcing rop3SliceBusy:
  // If an asset load is pending, a subsequent tick MUST NOT advance the counter
  // or corrupt the captured frame counter.
  // With the fix, boot.paintTitle captured frameNo = 1 at entry!
  assert.equal(boot.titleStatus().titleCell, 0, 'cell before load resolves is 0');

  // Resolve the delayed image load
  resolveDelayedImages();
  await paintPromise1;

  // After the first title frame (counter 1, odd):
  // MainFrame counter was 1 (odd).
  // Title_Render @0x401b8..0x401e8 only increments stored cell on EVEN counter (`tst counter, #1`).
  // So stored cell must still be 0!
  assert.equal(boot.titleStatus().titleCell, 0, 'first title paint (counter 1, odd) stores cell 0');

  // Frame 2: second slice (counter 1 -> 2, even)
  const c2 = boot.stepMainFrame();
  assert.equal(c2, 2, 'second title frame counter is 2');
  await boot.paintTitle();

  // On second title frame:
  // MainFrame counter is 2 (even).
  // Title_Render drew cell 0 (because stored was 0), and then stepped stored cell 0 -> 1!
  assert.equal(boot.titleStatus().titleCell, 1, 'second title paint (counter 2, even) steps stored cell to 1');

  // Frame 3: third slice (counter 2 -> 3, odd)
  const c3 = boot.stepMainFrame();
  assert.equal(c3, 3, 'third title frame counter is 3');
  await boot.paintTitle();

  // On third title frame:
  // Drew cell 1, stored cell remains 1 (odd counter).
  assert.equal(boot.titleStatus().titleCell, 1, 'third title paint (counter 3, odd) keeps stored cell 1');
});

test('S07-R2-03: rop3GameSlice sets rop3SliceBusy during pre-game paints, preventing duplicate stepMainFrame and audio polls', async () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const sliceMatch = appSrc.match(/async function rop3GameSlice\(\) \{([\s\S]*?)\n    \}/);
  assert.ok(sliceMatch, 'rop3GameSlice found in src/app.js');

  let finishPaint = null;
  let pollCount = 0;
  let mainFrameSteps = 0;

  const mockBoot = {
    stepMainFrame() {
      mainFrameSteps += 1;
      return mainFrameSteps;
    },
  };

  let tickStarted = 0;
  const mockTitleAdapter = {
    tick() {
      tickStarted += 1;
      return new Promise((resolve) => {
        finishPaint = resolve;
      });
    },
  };

  const mockAudio = {
    poll() {
      pollCount += 1;
    },
  };

  const canvas = { dataset: {} };
  const ctx = {
    rop3SliceBusy: false,
    rop3: { stepMainFrame: () => mockBoot.stepMainFrame() },
    rop3RoomWallPendingMs: undefined,
    rop3RoomWallFracMs: 0,
    rop3GameStarted: false,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    gate: { isCurrent: () => true },
    token: 1,
    rop3AppHidden: false,
    rop3Host: {
      title: mockTitleAdapter,
      audio: mockAudio,
    },
    canvas,
  };

  // Construct rop3GameSlice in mock context
  const runSlice = new Function(
    'ctx',
    `with (ctx) {
      return async function rop3GameSlice() {
        ${sliceMatch[1]}
      };
    }`
  )(ctx);

  // First call to rop3GameSlice begins pre-game tick
  const p1 = runSlice();
  assert.equal(ctx.rop3SliceBusy, true, 'rop3SliceBusy must be true while pre-game slice is in flight');
  assert.equal(mainFrameSteps, 1, 'stepMainFrame ran once');
  assert.equal(tickStarted, 1, 'title tick started');

  // Second call while first is in-flight: must be rejected by rop3SliceBusy
  const p2 = runSlice();
  assert.equal(mainFrameSteps, 1, 'stepMainFrame must NOT run again while slice is busy');
  assert.equal(tickStarted, 1, 'title tick must NOT run again');

  // Finish the in-flight paint
  finishPaint();
  await Promise.all([p1, p2]);

  assert.equal(ctx.rop3SliceBusy, false, 'rop3SliceBusy reset after slice finishes');
  assert.equal(pollCount, 1, 'audio.poll ran exactly once, not duplicated');
  assert.equal(mainFrameSteps, 1, 'stepMainFrame remained 1');
});

function productionPumpSource() {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const extract = (name, isAsync) => {
    const body = appSrc.match(new RegExp(`${isAsync ? 'async ' : ''}function ${name}\\([^]*?\\n    \\}`));
    assert.ok(body, `${name} is present in src/app.js`);
    return body[0];
  };
  // timerCB @0x7ea48 and MyTimer_setTimerAfterPaint @0x7e94c, as the host pump.
  return `${extract('rop3GameSlice', true)}\n${extract('rop3Pump', false)}`;
}

function hostPump() {
  let wall = 1000;
  let releasePaint = null;
  const pending = new Promise((resolve) => { releasePaint = resolve; });
  const counts = { steps: 0, polls: 0, pops: 0, menus: 0, saves: 0 };
  const c = vm.createContext({
    performance: { now: () => wall },
    Date: { now: () => wall },
    Number,
    Math,
    gate: { isCurrent: () => true },
    token: 1,
    rop3AppHidden: false,
    rop3: { session: { _hostPumpDeadline: 1001 }, stepMainFrame: () => { counts.steps += 1; return counts.steps; } },
    rop3SliceBusy: false,
    rop3GameStarted: false,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      saves: {
        quickSavePopup: { deferred: false },
        advanceSave() { counts.saves += 1; },
        consumePendingTouch() {},
      },
      title: { tick: () => pending },
      audio: { poll: () => { counts.polls += 1; } },
    },
    rop3Mini: null,
    rop3PumpLastTs: 1000,
    rop3PumpWallLastMs: 1000,
    rop3PumpPerfLastMs: 1000,
    rop3RoomWallPendingMs: undefined,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3FramePeriodMs: 50,
    rop3WallNow: () => wall,
    rop3PlaytimeSlice: () => {},
    rop3GameMenuSlice: () => { counts.menus += 1; },
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => { counts.pops += 1; },
    rop3QuickSaveBandSlice: () => {},
    rop3PaintFrame: () => {},
    rop3SyncElementFrameRate: () => { c.rop3FramePeriodMs = 100; },
    requestAnimationFrame: () => {},
    canvas: { dataset: {} },
  });
  vm.runInContext(productionPumpSource(), c);
  return {
    c,
    counts,
    setWall(ms) { wall = ms; },
    releasePaint,
  };
}

test('S07-R2-03: production rop3Pump serializes timerCB and arms from the completion clock (0x7ea48, 0x7e94c)', async () => {
  const host = hostPump();
  host.c.rop3Pump(1000);
  assert.equal(host.counts.steps, 1, 'one MainFrame_Process');
  assert.equal(host.counts.pops, 0, 'MissionData_drawPop waits for owner paint (S17-V01)');
  assert.equal(host.counts.menus, 1, 'one menu slice');
  assert.equal(host.counts.saves, 1, 'one ProcessSave');
  assert.equal(host.counts.polls, 0, 'poll waits for the paint');
  assert.equal(host.c.rop3.session._hostFrameSeq, 1);
  assert.equal(host.c.rop3.session._hostPumpDeadline, 1001, 'deadline stays until the callback returns');

  host.setWall(1050);
  host.c.rop3Pump(1050);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(host.c.rop3.session._hostFrameSeq, 1, 'a poll during the paint is not another timerCB');
  assert.equal(host.counts.pops, 0, 'MissionPopSlice still waits while owner paint is in flight');
  assert.equal(host.counts.menus, 1);
  assert.equal(host.counts.saves, 1);
  assert.equal(host.counts.steps, 1);
  assert.equal(host.counts.polls, 0);

  // The completing callback reads the period SetElementFunc stored during Render.
  host.setWall(1200);
  host.releasePaint();
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
  assert.equal(host.counts.polls, 1, 'the post-flush poll runs once, after the paint');
  assert.equal(host.counts.pops, 1, 'one MissionData_drawPop after owner paint completes');
  assert.equal(host.counts.steps, 1);
  assert.equal(host.c.rop3.session._hostFrameSeq, 1);
  // frameStart 1000, completion 1200, elapsed 200; period updated to 100.
  // delay = max(100, 200 + 10) = 210, deadline = 1210. MyTimer_setTimerAfterPaint @0x7e978/@0x7e9b0.
  assert.equal(host.c.rop3.session._hostPumpDeadline, 1210);
  assert.equal(host.c.canvas.dataset.rop3HostError, undefined);
});

test('S07-R2-03: QuitMenu tick returns the owner paint promise (QuitMenu_Render @0x6f8fc)', async () => {
  let releasePaint = null;
  const adapter = createRoP3TitleAdapter({
    ctx: { canvas: { width: 240, height: 400 } },
    touch: () => ({}),
    content: () => ({}),
    assets: () => ({}),
    publish: () => {},
    titleNative: {
      // paint+key select the native owner; QuitMenu_Render is paintQuit.
      paint: async () => 'title',
      key: () => 'menu',
      paintQuit: () => new Promise((resolve) => { releasePaint = () => resolve({ audit: [] }); }),
      openQuit: () => {},
    },
    session: { titleOnPhase: () => {} },
  });
  adapter.openMainMenu();
  assert.equal(adapter.handleKey('CLR'), 'quit-menu');
  const first = adapter.tick(50);
  assert.equal(typeof first?.then, 'function', 'the host awaits paintQuit');
  assert.equal(adapter.tick(50), first, 'a re-entered tick keeps the same paint');
  await Promise.resolve();
  releasePaint();
  assert.equal(await first, 1);
});

test('S07-R2-03: pump deadline isolates frameStart clock domain from completion clock domain (0x7ea48, 0x7e94c)', async () => {
  let wall = 2766;
  const c = vm.createContext({
    performance: { now: () => wall },
    Date: { now: () => wall },
    Number,
    Math,
    gate: { isCurrent: () => true },
    token: 1,
    rop3AppHidden: false,
    rop3: { session: { _hostPumpDeadline: 151 }, stepMainFrame: () => 1 },
    rop3SliceBusy: false,
    rop3GameStarted: false,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      saves: { quickSavePopup: null },
      title: { tick: () => null },
      audio: { poll() {} },
    },
    rop3Mini: null,
    rop3PumpLastTs: 100,
    rop3PumpWallLastMs: 100,
    rop3PumpPerfLastMs: 100,
    rop3RoomWallPendingMs: undefined,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3FramePeriodMs: 50,
    rop3WallNow: () => wall,
    rop3PlaytimeSlice: () => {},
    rop3GameMenuSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
    rop3PaintFrame: () => {},
    rop3SyncElementFrameRate: () => {},
    requestAnimationFrame: () => {},
    canvas: { dataset: {} },
  });
  vm.runInContext(productionPumpSource(), c);
  // Delivery with synthetic rAF ts 150 while native wall clock (MC_knlCurrentTime,
  // S18-02) is 2766: frameStart and completion both stay in the wall domain, so
  // elapsed is 0 and deadline is 2766 + 50 = 2816 (never subtracting ts 150).
  c.rop3Pump(150);
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
  assert.equal(c.rop3.session._hostPumpDeadline, 2816, 'wall-clock pump keeps frameStart and completion in wall domain (2766 + 50)');

  // Fallback harness without rop3WallNow: frameStart uses rAF ts (150) and
  // sampleCompletionClock pairs performance.now (150) instead of Date.now (2766).
  let perf = 150;
  c.performance = { now: () => perf };
  c.rop3WallNow = undefined;
  c.rop3.session._hostPumpDeadline = 151;
  c.rop3Pump(150);
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
  assert.equal(c.rop3.session._hostPumpDeadline, 200, 'deadline must be 200, not corrupted by completion clock');
});

function hostGameOverPump(renderMs) {
  // Production rop3GameSlice + rop3Pump with the GameOver owner, whose paint is
  // synchronous. tick() advances the wall clock by renderMs while the slice is
  // still on the stack; the completion sample must see that duration.
  let wall = 1000;
  const counts = { paints: 0, polls: 0 };
  const c = vm.createContext({
    performance: { now: () => wall },
    Date: { now: () => wall },
    Number,
    Math,
    gate: { isCurrent: () => true },
    token: 1,
    rop3AppHidden: false,
    rop3: {
      session: {
        _hostPumpDeadline: 1001,
        stepMainFrame: () => 1,
        snapshot: () => ({ wait: 'gameover', error: null }),
        clearPopupAckFrame() {},
        retireAckedPopup() {},
        mapId: 1,
        game: {},
      },
    },
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      saves: { quickSavePopup: null },
      gameover: {
        tick() { wall += renderMs; },
        status: () => ({ mounted: true, running: true, freed: false }),
        paint() { counts.paints += 1; },
      },
      audio: { poll: () => { counts.polls += 1; } },
    },
    rop3Mini: null,
    rop3PumpLastTs: 1000,
    rop3PumpWallLastMs: 1000,
    rop3PumpPerfLastMs: 1000,
    rop3RoomWallPendingMs: undefined,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3FramePeriodMs: 50,
    rop3WallNow: () => wall,
    rop3PlaytimeSlice: () => {},
    rop3GameMenuSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
    rop3PaintFrame: () => {},
    rop3SyncElementFrameRate: () => {},
    ensureRoP3GameOverMount: () => {},
    syncRoP3SelectMount: () => {},
    publishRoP3VmState: () => {},
    requestAnimationFrame: () => {},
    canvas: { dataset: {} },
  });
  vm.runInContext(productionPumpSource(), c);
  return { c, counts };
}

test('S07-R2-03: a synchronous slow owner measures paired-clock elapsed too (0x7e954..0x7e9c0)', () => {
  // timerCB @0x7ea64 stores MC_knlCurrentTime; MyTimer_setTimerAfterPaint
  // @0x7e954 samples it again and @0x7e96c subtracts -> elapsed is the real
  // callback duration. @0x7e978 computes period - elapsed and @0x7e9b0/
  // @0x7e9b8 floor it at 10 ms. The owner's paint being synchronous does not
  // skip that measurement.
  const slow = hostGameOverPump(200);
  slow.c.rop3Pump(1000);
  assert.equal(slow.counts.paints, 1, 'the synchronous GameOver paint ran once');
  // frameStart 1000, elapsed 200, period 50: 1000 + max(50, 200 + 10) = 1210.
  assert.equal(slow.c.rop3.session._hostPumpDeadline, 1210,
    'a 200 ms synchronous completion arms the native delay from the measured elapsed');
  assert.equal(slow.c.canvas.dataset.rop3HostError, undefined);

  // The 10 ms floor boundary: elapsed 40 -> max(50, 50) = 50 (1050);
  // elapsed 41 -> max(50, 51) = 51 (1051), exactly the native @0x7e978/@0x7e9b0 split.
  const under = hostGameOverPump(40);
  under.c.rop3Pump(1000);
  assert.equal(under.c.rop3.session._hostPumpDeadline, 1050, 'elapsed 40 keeps the 50 ms period');
  const over = hostGameOverPump(41);
  over.c.rop3Pump(1000);
  assert.equal(over.c.rop3.session._hostPumpDeadline, 1051, 'elapsed 41 outruns period - 10');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-r2-04-menu-selmot-reset.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-r2-04-menu-selmot-reset", async () => {
      const bootPack3 = __imp_0_bootPack3;
/**
 * S07-R2-04: Returning to the same main-menu row between paints loses the selection animation reset.
 *
 * Native reference:
 * - MainMenu_KeyPressed @0x70fb4:
 *   0x71104 calls MenuFrame_keyUpDownRow; when it moves, 0x71130..0x71140 passes signed curSel*2
 *   to MainMenu_setSelMot for EACH key event.
 * - MainMenu_setSelMot @0x6e728:
 *   0x6e73c stores the motion argument (_iMMSprMot) and 0x6e748 unconditionally zeroes _cSprMM+0x40.
 * - MainMenu_checkTouchPoint @0x70b6c:
 *   Calls MainMenu_setSelMot(curSel*2) immediately upon touch move.
 */


test('S07-R2-04: DOWN then UP between paints resets MainMenu selection animation to action 0 cell 0', async () => {
  const { boot } = await bootPack3();

  const titleNative = {
    paint: () => boot.paintTitle(),
    key: (code) => boot.titleKey(code),
    paintMenu: (curSel) => boot.paintMainMenu(curSel),
    resetMenu: (full) => boot.resetMainMenu(full),
    menuMoved: (curSel) => boot.mainMenuMoved(curSel),
    paintStart: (curSel, mainSel, labels) => boot.paintStartMenu(curSel, mainSel, labels),
    openStart: (fresh) => boot.openStartMenu(fresh),
    startMoved: () => boot.startMenuMoved(),
    startReady: () => boot.startMenuReady(),
  };

  const adapter = createRoP3TitleAdapter({
    container: { appendChild: () => {}, querySelector: () => null, remove: () => {} },
    content: () => null,
    session: {
      titleActivate: () => {},
      titleOnPhase: () => {},
      titleHasSave: () => false,
      titleTouchSfx: () => {},
    },
    titleNative,
  });

  adapter.mount();
  adapter.openMainMenu();
  assert.equal(adapter.status().phase, 'menu', 'Must be in menu phase');

  // Paint 7 menu frames at row 0 so row 0 finishes entry action 0 (maxFrame=2) and enters idle action 1
  let lastAudit = null;
  for (let i = 0; i < 7; i += 1) {
    boot.stepMainFrame();
    lastAudit = await boot.paintMainMenu(adapter.status().menuSel);
  }

  const mmSprAudit7 = lastAudit.audit.find((a) => a.sprite === 'MMSPR');
  assert.ok(mmSprAudit7, 'MMSPR op must be present in menu paint audit');
  assert.equal(mmSprAudit7.action, 1, 'Row 0 must be in idle loop action 1 after 7 frames');

  // Now press DOWN then UP within the same paint interval (before next paint)
  const downRes = adapter.handleKey('down');
  assert.equal(downRes, 'move', 'DOWN must report move');
  assert.equal(adapter.status().menuSel, 1, 'Cursor must move to row 1');

  const upRes = adapter.handleKey('up');
  assert.equal(upRes, 'move', 'UP must report move');
  assert.equal(adapter.status().menuSel, 0, 'Cursor must return to row 0');

  // Paint the next frame at row 0
  boot.stepMainFrame();
  const nextAudit = await boot.paintMainMenu(adapter.status().menuSel);
  const mmSprNext = nextAudit.audit.find((a) => a.sprite === 'MMSPR');

  assert.ok(mmSprNext, 'MMSPR op must be present in menu paint audit');
  // Native rule: MainMenu_KeyPressed -> MainMenu_setSelMot(0*2) reset motion to 0, cell to 0
  assert.equal(mmSprNext.action, 0, 'Selection animation must reset to action 0 after DOWN then UP');
  assert.equal(mmSprNext.cell, 0, 'Selection animation cell must reset to cell 0 after DOWN then UP');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-r2-05-playtime-load-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-r2-05-playtime-load-clock", async () => {
/**
 * S07-R2-05: Fresh-game resource loading is omitted from the playtime clock.
 *
 * Native reference:
 * - LoadFrame_Process @0x6d8cc:
 *   The normal loadWhat=3 arm calls MainMenu_freeRes at 0x6d964,
 *   GameFrame_PlaytimeStart at 0x6d968, then GameFrame_loadRes at 0x6d96c.
 *   The start stamp precedes resource loading.
 * - GameFrame_PlaytimeStart @0x4fd30:
 *   0x4fd3c reads MC_knlCurrentTime and 0x4fd40 writes the 64-bit start stamp at GameFrame+0x60.
 *   GameFrame_PlaytimePause(1) 0x4fcc4..0x4fcec later folds now-stamp into _lPlayTime.
 *   The real fresh-game initialization leaves +0x68 unpaused (0).
 */



const ROOT = fileURLToPath(new URL('..', __TESTS_URL));

test('S07-R2-05: Fresh-game resource loading time counts toward playtime clock (2000 ms load + 50 ms play = 2050 ms)', async () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');

  // Extract startRoP3Run and rop3PlaytimeSlice from app.js
  const startMatch = appSrc.match(/async function startRoP3Run\(mode\) \{([\s\S]*?)\n    \}/);
  assert.ok(startMatch, 'startRoP3Run must be present in src/app.js');

  const sliceMatch = appSrc.match(/function rop3PlaytimeSlice\(dtMs\) \{([\s\S]*?)\n    \}/);
  assert.ok(sliceMatch, 'rop3PlaytimeSlice must be present in src/app.js');

  const game = { playTimeMs: 0 };
  const playClock = createRoP3PlayClock();
  let finishLoad = null;

  const session = {
    game,
    profile: { endings: [0, 0, 0, 0] },
    elementEnterSeq: () => 0,
    resetRoP3Run: () => {},
  };

  const saves = {
    loadRun: () => null,
    hasRunSave: () => false,
    writeFreshRun: () => {},
    freshRunBag: () => [],
    quickSavePopup: null,
  };

  const runDriver = createRoP3RunDriver({
    session,
    saves,
    newGame: () => new Promise((resolve) => {
      finishLoad = resolve;
    }),
    resetRun: () => {
      playClock.paused = 0;
      playClock.runMs = 0;
    },
    audio: {},
    title: { unmount: () => {} },
  });

  const canvas = { dataset: {} };
  const ctx = {
    rop3GameStarted: false,
    rop3StartInFlight: false,
    rop3LoadingRes: false,
    rop3LoadAccruedMs: 0,
    rop3: { session },
    rop3PlayClock: playClock,
    rop3Host: { saves, title: { mount: () => {} } },
    rop3RunDriver: runDriver,
    rop3Shell: { leaf: null, menu: null },
    canvas,
    rop3SyncElementFrameRate: () => {},
    notify: () => {},
    playtimeStartRoP3,
    playtimeAdvanceRoP3,
    playtimePauseRoP3,
  };

  const startRoP3Run = new Function('ctx', `with (ctx) {
    return async function startRoP3Run(mode) {
      ${startMatch[1]}
    };
  }`)(ctx);

  const rop3PlaytimeSlice = new Function('ctx', `with (ctx) {
    return function rop3PlaytimeSlice(dtMs) {
      ${sliceMatch[1]}
    };
  }`)(ctx);

  // Start fresh game (mode 'new')
  const startPromise = startRoP3Run('new');

  // Simulate 40 timer deliveries of 50 ms each (= 2000 ms total load time) during resource loading
  for (let i = 0; i < 40; i += 1) {
    rop3PlaytimeSlice(50);
  }

  // Complete resource loading
  finishLoad({ mapId: 0 });
  await startPromise;

  assert.equal(ctx.rop3GameStarted, true, 'Game must be marked started after startup');

  // 1 slice of 50 ms gameplay
  rop3PlaytimeSlice(50);

  // Fold playtime (e.g. quick save, menu open or pause: GameFrame_PlaytimePause(1))
  playtimePauseRoP3(playClock, game, 1);

  // Native rule (LoadFrame_Process @0x6d968 PlaytimeStart precedes loadRes @0x6d96c):
  // 2000 ms loading time + 50 ms gameplay must fold into playTimeMs = 2050 ms.
  assert.equal(
    game.playTimeMs,
    2050,
    `Playtime must include resource loading time: expected 2050 ms, got ${game.playTimeMs} ms`
  );
});

test('S07-R2-05: load time folded once at PlaytimePause is not charged again by the next pump (0x6d968, 0x4fd30, 0x4fcc4)', async () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const take = (re, label) => {
    const body = appSrc.match(re);
    assert.ok(body, `${label} is present in src/app.js`);
    return body[0];
  };
  const startSrc = take(/async function startRoP3Run\(mode\) \{[\s\S]*?\n    \}/, 'startRoP3Run');
  const sliceSrc = take(/function rop3PlaytimeSlice\(dtMs\) \{[\s\S]*?\n    \}/, 'rop3PlaytimeSlice');
  const pumpSrc = take(/function rop3Pump\(ts\) \{[\s\S]*?\n    \}/, 'rop3Pump');

  const game = { playTimeMs: 0 };
  const playClock = createRoP3PlayClock();
  let wall = 1000;
  let finishLoad = null;
  const session = {
    game,
    profile: { endings: [0, 0, 0, 0] },
    elementEnterSeq: () => 0,
    resetRoP3Run: () => {},
    _hostPumpDeadline: 1000,
  };
  const saves = {
    loadRun: () => null,
    hasRunSave: () => false,
    writeFreshRun: () => {},
    freshRunBag: () => [],
    quickSavePopup: null,
  };
  const runDriver = createRoP3RunDriver({
    session,
    saves,
    newGame: () => new Promise((resolve) => { finishLoad = resolve; }),
    resetRun: () => { playClock.paused = 0; playClock.runMs = 0; },
    audio: {},
    title: { unmount: () => {} },
  });
  const ctx = {
    rop3GameStarted: false,
    rop3StartInFlight: false,
    rop3LoadingRes: false,
    rop3LoadAccruedMs: 0,
    rop3PlayWallCreditMs: 0,
    rop3: { session },
    rop3PlayClock: playClock,
    rop3Host: { saves, title: { mount: () => {} }, audio: { poll() {} } },
    rop3RunDriver: runDriver,
    rop3Shell: { leaf: null, menu: null, front: null, collection: null, titleLeaf: null },
    canvas: { dataset: {} },
    rop3SyncElementFrameRate: () => {},
    notify: () => {},
    playtimeStartRoP3,
    playtimeAdvanceRoP3,
    playtimePauseRoP3,
    performance: { now: () => wall },
    Date: { now: () => wall },
    rop3WallNow: () => wall,
    rop3PumpLastTs: 1000,
    rop3PumpWallLastMs: 1000,
    rop3PumpPerfLastMs: 1000,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3FramePeriodMs: 50,
    rop3AppHidden: false,
    rop3Mini: null,
    rop3SliceBusy: false,
    gate: { isCurrent: () => true },
    token: 1,
    requestAnimationFrame: () => {},
    rop3PaintFrame: () => {},
    rop3GameSlice: () => {},
    rop3GameMenuSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
  };
  const api = new Function('ctx', `with (ctx) {
    ${sliceSrc}
    ${startSrc}
    ${pumpSrc}
    return { startRoP3Run, rop3PlaytimeSlice, rop3Pump };
  }`)(ctx);

  const started = api.startRoP3Run('new');
  wall = 1025;
  finishLoad({ mapId: 0 });
  await started;
  assert.equal(playClock.runMs, 25, 'PlaytimeStart @0x4fd30 through load end folds 25 ms once');

  wall = 1050;
  api.rop3Pump(1050);
  playtimePauseRoP3(playClock, game, 1);
  // The pump's wall delta is 50 ms (1000..1050) and already contains the 25 ms
  // load. Native folds that load once, so the pause total is 50, not 75.
  assert.equal(game.playTimeMs, 50, `next pump must not count the load again, got ${game.playTimeMs}`);
  assert.equal(ctx.canvas.dataset.rop3HostError, undefined);
});

test('S07-R2-05: start between pump deliveries excludes pre-start interval (start 1015, end 1025, pause 1050 = 35 ms) (0x6d968, 0x4fd30, 0x4fcc4)', async () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const take = (re, label) => {
    const body = appSrc.match(re);
    assert.ok(body, `${label} is present in src/app.js`);
    return body[0];
  };
  const startSrc = take(/async function startRoP3Run\(mode\) \{[\s\S]*?\n    \}/, 'startRoP3Run');
  const sliceSrc = take(/function rop3PlaytimeSlice\(dtMs\) \{[\s\S]*?\n    \}/, 'rop3PlaytimeSlice');
  const pumpSrc = take(/function rop3Pump\(ts\) \{[\s\S]*?\n    \}/, 'rop3Pump');

  const game = { playTimeMs: 0 };
  const playClock = createRoP3PlayClock();
  let wall = 1000;
  let finishLoad = null;
  const session = {
    game,
    profile: { endings: [0, 0, 0, 0] },
    elementEnterSeq: () => 0,
    resetRoP3Run: () => {},
    _hostPumpDeadline: 1000,
  };
  const saves = {
    loadRun: () => null,
    hasRunSave: () => false,
    writeFreshRun: () => {},
    freshRunBag: () => [],
    quickSavePopup: null,
  };
  const runDriver = createRoP3RunDriver({
    session,
    saves,
    newGame: () => new Promise((resolve) => { finishLoad = resolve; }),
    resetRun: () => { playClock.paused = 0; playClock.runMs = 0; },
    audio: {},
    title: { unmount: () => {} },
  });
  const ctx = {
    rop3GameStarted: false,
    rop3StartInFlight: false,
    rop3LoadingRes: false,
    rop3LoadAccruedMs: 0,
    rop3PlayWallCreditMs: 0,
    rop3: { session },
    rop3PlayClock: playClock,
    rop3Host: { saves, title: { mount: () => {} }, audio: { poll() {} } },
    rop3RunDriver: runDriver,
    rop3Shell: { leaf: null, menu: null, front: null, collection: null, titleLeaf: null },
    canvas: { dataset: {} },
    rop3SyncElementFrameRate: () => {},
    notify: () => {},
    playtimeStartRoP3,
    playtimeAdvanceRoP3,
    playtimePauseRoP3,
    performance: { now: () => wall },
    Date: { now: () => wall },
    rop3WallNow: () => wall,
    rop3PumpLastTs: 1000,
    rop3PumpWallLastMs: 1000,
    rop3PumpPerfLastMs: 1000,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3FramePeriodMs: 50,
    rop3AppHidden: false,
    rop3Mini: null,
    rop3SliceBusy: false,
    gate: { isCurrent: () => true },
    token: 1,
    requestAnimationFrame: () => {},
    rop3PaintFrame: () => {},
    rop3GameSlice: () => {},
    rop3GameMenuSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
  };
  const api = new Function('ctx', `with (ctx) {
    ${sliceSrc}
    ${startSrc}
    ${pumpSrc}
    return { startRoP3Run, rop3PlaytimeSlice, rop3Pump };
  }`)(ctx);

  // Previous pump finished at 1000. Fresh run starts at 1015 (unaligned).
  wall = 1015;
  const started = api.startRoP3Run('new');
  wall = 1025;
  finishLoad({ mapId: 0 });
  await started;
  assert.equal(playClock.runMs, 10, 'PlaytimeStart @0x4fd30 (1015) through load end (1025) folds 10 ms');

  wall = 1050;
  api.rop3Pump(1050);
  playtimePauseRoP3(playClock, game, 1);
  // Interval 1015..1050 is 35 ms total. At base commit fc6984d828fab95e213d876999222382bf420c12,
  // pre-start 1000..1015 was not excluded, giving 50 ms.
  assert.equal(game.playTimeMs, 35, `playtime must be 35 ms from start 1015 to 1050, got ${game.playTimeMs}`);
  assert.equal(ctx.canvas.dataset.rop3HostError, undefined);
});

test('S07-R2-05: start between pump deliveries with pump during loading folds each interval once (start 1015, mid 1050, end 1075, final 1100 = 85 ms) (0x6d968, 0x4fd30, 0x4fcc4)', async () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const take = (re, label) => {
    const body = appSrc.match(re);
    assert.ok(body, `${label} is present in src/app.js`);
    return body[0];
  };
  const startSrc = take(/async function startRoP3Run\(mode\) \{[\s\S]*?\n    \}/, 'startRoP3Run');
  const sliceSrc = take(/function rop3PlaytimeSlice\(dtMs\) \{[\s\S]*?\n    \}/, 'rop3PlaytimeSlice');
  const pumpSrc = take(/function rop3Pump\(ts\) \{[\s\S]*?\n    \}/, 'rop3Pump');

  const game = { playTimeMs: 0 };
  const playClock = createRoP3PlayClock();
  let wall = 1000;
  let finishLoad = null;
  const session = {
    game,
    profile: { endings: [0, 0, 0, 0] },
    elementEnterSeq: () => 0,
    resetRoP3Run: () => {},
    _hostPumpDeadline: 1000,
  };
  const saves = {
    loadRun: () => null,
    hasRunSave: () => false,
    writeFreshRun: () => {},
    freshRunBag: () => [],
    quickSavePopup: null,
  };
  const runDriver = createRoP3RunDriver({
    session,
    saves,
    newGame: () => new Promise((resolve) => { finishLoad = resolve; }),
    resetRun: () => { playClock.paused = 0; playClock.runMs = 0; },
    audio: {},
    title: { unmount: () => {} },
  });
  const ctx = {
    rop3GameStarted: false,
    rop3StartInFlight: false,
    rop3LoadingRes: false,
    rop3LoadAccruedMs: 0,
    rop3PlayWallCreditMs: 0,
    rop3: { session },
    rop3PlayClock: playClock,
    rop3Host: { saves, title: { mount: () => {} }, audio: { poll() {} } },
    rop3RunDriver: runDriver,
    rop3Shell: { leaf: null, menu: null, front: null, collection: null, titleLeaf: null },
    canvas: { dataset: {} },
    rop3SyncElementFrameRate: () => {},
    notify: () => {},
    playtimeStartRoP3,
    playtimeAdvanceRoP3,
    playtimePauseRoP3,
    performance: { now: () => wall },
    Date: { now: () => wall },
    rop3WallNow: () => wall,
    rop3PumpLastTs: 1000,
    rop3PumpWallLastMs: 1000,
    rop3PumpPerfLastMs: 1000,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3FramePeriodMs: 50,
    rop3AppHidden: false,
    rop3Mini: null,
    rop3SliceBusy: false,
    gate: { isCurrent: () => true },
    token: 1,
    requestAnimationFrame: () => {},
    rop3PaintFrame: () => {},
    rop3GameSlice: () => {},
    rop3GameMenuSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
  };
  const api = new Function('ctx', `with (ctx) {
    ${sliceSrc}
    ${startSrc}
    ${pumpSrc}
    return { startRoP3Run, rop3PlaytimeSlice, rop3Pump };
  }`)(ctx);

  wall = 1015;
  const started = api.startRoP3Run('new');
  // Pump during loading at 1050
  wall = 1050;
  api.rop3Pump(1050);

  // Load completes at 1075
  wall = 1075;
  finishLoad({ mapId: 0 });
  await started;
  assert.equal(playClock.runMs, 60, 'PlaytimeStart (1015) through load completion (1075) folds 60 ms');

  // Final pump at 1100
  wall = 1100;
  api.rop3Pump(1100);
  playtimePauseRoP3(playClock, game, 1);
  // Total interval 1015..1100 is 85 ms. At base commit fc6984d828fab95e213d876999222382bf420c12,
  // pre-start interval was charged, giving 100 ms.
  assert.equal(game.playTimeMs, 85, `playtime must be 85 ms, got ${game.playTimeMs}`);
  assert.equal(ctx.canvas.dataset.rop3HostError, undefined);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-r2-08-opening-delay-decrement.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-r2-08-opening-delay-decrement", async () => {
/** S07-R2-08: New-game landing paints opening delay with its native first decrement
 *
 * Native rule:
 * - LoadFrame_Finalize @0x6d7e0: LW3 nextFrame 4 calls EventMgr_onMsgMapLoaded @0x6d894,
 *   installing the scene's event renderer in the loader Process itself.
 * - timerCB @0x7ea48: MainFrame_Process at 0x7ea68 is immediately followed by
 *   MainFrame_Render at 0x7ea6c, which dispatches newly installed EventMgr_Render on
 *   the same loader frame.
 * - EventMgr_onFunctions @0x4ac58: Opcode 13 sets authored delay = 10 (ms/SCR_M_00).
 * - EventMgr_tickMovie @0x49d48: Opcode 13 dispatch 0x49db0 -> 0x4a08c: load [em+4],
 *   subtract 1 at 0x4a094, store at 0x4a09c. Loader Process plus first Render leaves
 *   delay = 9, not 10. The first text box begins on painted frame index 9.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function fakeRenderer(dimensions = new Map()) {
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    strokeRect: (x, y, w, h) => ops.push(['strokeRect', x, y, w, h]),
    drawImage: (img, x, y) => ops.push(['drawImage', img.__id ?? 'img', x, y]),
    beginPath: () => {},
    rect: () => {},
    roundRect: () => {},
    fill: () => {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  return {
    ctx,
    ops,
    async loadImage(src) {
      const dims = dimensions.get(src) ?? { width: 240, height: 320 };
      return { __id: src, width: dims.width, height: dims.height, px: new Uint8ClampedArray(dims.width * dims.height * 4) };
    },
  };
}

async function bootPack3() {
  const base = path.join(A3);
  const fetchJson = async (name) => readJson(path.join(base, name));
  const manifestJson = readJson(path.join(base, 'manifest.json'));
  const dimensions = new Map();
  for (const img of manifestJson.images) dimensions.set(img.src, { width: img.width, height: img.height });
  const renderer = fakeRenderer(dimensions);
  const status = { text: '' };
  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: (t) => { status.text = t; },
  });
  return { boot, renderer, status };
}

test('S07-R2-08: drainOpening({ holdDialogue: true }) consumes native first delay decrement (10 -> 9)', async () => {
  const { boot } = await bootPack3();
  boot.session.resetRoP3Run();
  const held = await boot.drainOpening({ holdDialogue: true });

  // Native: EventMgr_tickMovie @0x4a08c decrements delay from 10 to 9 on loader-frame Render
  assert.equal(held.wait, 'delay');
  assert.equal(boot.session.delayTicks, 9, 'first painted opening frame must end with delay 9, not 10');

  // Exactly 9 subsequent timer ticks burn down the delay to reach opcode 54 disclaimer
  for (let i = 0; i < 9; i += 1) {
    boot.session.tick(50);
  }
  assert.equal(boot.session.wait, 'dialogue', 'opcode 54 disclaimer begins on painted frame index 9');
  assert.equal(boot.session.dialogue.opcode, 54);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-r2-09-cold-options-tab-unloaded.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-r2-09-cold-options-tab-unloaded", async () => {
/**
 * S07-R2-09: Cold options tab shortcut opens a populated keyword list
 * instead of the original unloaded-data failure.
 *
 * Native evidence:
 * - GameMenu_LeftRight @0x56318: 0x56338..0x56348 shifts the persistent zero-count
 *   _gameMenu cursor (0 -> 1); 0x56394..0x5639c calls GameMenu_select(1).
 * - GameMenu_select @0x55c68: table at 0x55c98..0x55ca8 sends 1 to KeywordMenu_OnMsgOpen(1) @0x55cc4.
 * - KeywordMenu_OnMsgOpen @0x6c94c: calls initTemp then KeywordMenu_init @0x6c58c without
 *   CollMain_loadRes (@0x8dca4) or ItemData_loadWhichItemData(6).
 * - CSV_getByte @0x6a6b8: 0x6a6dc loads _pItemData[6] (DI_06), which is NULL (0) on cold boot;
 *   0x6a6e0 performs unchecked ldrsb at computed CSV offset, crashing with null dereference.
 * - CollMain_loadRes @0x8dcfc loads DI_06 into _pItemData[6], and CollMain_freeRes @0x8dd2c
 *   (@0x8dd70-@0x8dd74) frees DI_06. Outside Collection, DI_06 is unloaded.
 *
 * ORIGINAL-BUG P3-S07-R2-09: Cold options tab shortcut to KeywordMenu bypasses CollMain_loadRes;
 * CSV_getByte @0x6a6b8 fails on unloaded _pItemData[6] (DI_06).
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const root = fileURLToPath(new URL('..', __TESTS_URL));

class FakeContext {
  constructor(canvas) {
    this.canvas = canvas;
    this.calls = [];
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1;
    this.lineWidth = 1; this.textAlign = ''; this.font = '';
    this.imageSmoothingEnabled = false;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  beginPath(...a) { this._record('beginPath', a); }
  rect(...a) { this._record('rect', a); }
  clip(...a) { this._record('clip', a); }
  translate(...a) { this._record('translate', a); }
  scale(...a) { this._record('scale', a); }
  arc(...a) { this._record('arc', a); }
  fill(...a) { this._record('fill', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(...a) { this._record('putImageData', a); }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  append(...nodes) {
    for (const node of nodes) {
      if (!node) continue;
      node.parentNode = this;
      this.children.push(node);
      if (node.id && !ALL_ELEMENTS.includes(node)) ALL_ELEMENTS.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) { for (const child of [...this.children]) this.removeChild(child); this.append(...nodes); }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240;
    this.height = 400;
    this.dataset = {};
    this.context2d = new FakeContext(this);
  }
  getContext() { return this.context2d; }
  fire(kind, x, y) {
    this.dispatch(kind, {
      clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {}, target: null,
    });
  }
}

const RAF_QUEUE = [];
let rafNow = 0;
let wallNow = 1_800_000_000_000;
Date.now = () => wallNow;
globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};

const canvas = new FakeCanvas();
const body = new FakeElement('body');
const elements = new Map();
const docListeners = new Map();
const doc = {
  addEventListener(kind, fn) { if (!docListeners.has(kind)) docListeners.set(kind, []); docListeners.get(kind).push(fn); },
  removeEventListener(kind, fn) { const list = docListeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); },
  dispatch(kind, event = {}) { for (const fn of [...(docListeners.get(kind) ?? [])]) fn(event); },
  getElementById(id) {
    if (id === 'game') return canvas;
    if (id === 'body') return body;
    if (!elements.has(id)) {
      const hit = ALL_ELEMENTS.find((el) => el.id === id);
      if (hit) elements.set(id, hit);
      else { const created = new FakeElement(id); ALL_ELEMENTS.push(created); elements.set(id, created); }
    }
    return elements.get(id);
  },
  createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
  createTextNode: (text) => ({ text, parentNode: null }),
  hidden: false,
  body,
  exitFullscreen: () => Promise.resolve(),
  fullscreenElement: null,
  documentElement: { requestFullscreen: () => Promise.resolve() },
  activeElement: null,
};
const store = new Map();
globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
globalThis.document = doc;
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)); },
  removeItem: (key) => { store.delete(key); },
};
globalThis.fetch = async (url) => {
  const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
  const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
  let data;
  try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(data.toString('utf-8')),
    arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  };
};
const imageDims = new Map();
{
  const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
  for (const image of man.images) imageDims.set(image.src, { w: image.width, h: image.height });
}
globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
globalThis.Image = class {
  constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
  set src(value) {
    const dims = imageDims.get(String(value));
    if (dims) { this.width = dims.w; this.height = dims.h; }
    queueMicrotask(() => this.onload?.());
  }
};
globalThis.Audio = class {
  constructor() { this.loop = false; this.volume = 1; this.src = ''; }
  pause() {}
  play() { return Promise.resolve(); }
};
globalThis.AudioContext = class {
  constructor() { this.state = 'running'; this.destination = {}; }
  createGain() { return { connect() {}, gain: { value: 1 } }; }
  createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null }; }
  decodeAudioData() { return Promise.resolve({ duration: 1, numberOfChannels: 1, sampleRate: 44100 }); }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
};
globalThis.window = globalThis;

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    wallNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    await settle(1);
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(20); frames += 20; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=5");
await bootPack3();

const { ROP3_MAINMENU_ROWS } = await import("../../../src/packs/rop3/render/mainmenu.js");

test('S07-R2-09: Cold options tab shortcut fails with unloaded DI_06 CSV_getByte error', async () => {
  await driveUntil(() => canvas.dataset.rop3TitlePhase === 'title', 600, 'title mounted');

  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };

  // Skip title motion to menu
  for (let i = 0; i < 30 && canvas.dataset.rop3TitlePhase !== 'menu'; i += 1) {
    await tap(120, 200);
    await flushFrames(14);
  }
  assert.equal(canvas.dataset.rop3TitlePhase, 'menu', 'main menu active');

  // Open Options: row 2 in main menu
  const r2 = ROP3_MAINMENU_ROWS[2].rect;
  const cx2 = Math.round(r2.x + r2.w / 2);
  const cy2 = Math.round(r2.y + r2.h / 2);
  await tap(cx2, cy2); // move
  await tap(cx2, cy2); // activate

  await driveUntil(() => canvas.dataset.rop3TitleLeaf === 'opt', 300, 'options leaf opened');
  assert.equal(canvas.dataset.rop3TitleLeaf, 'opt', 'title leaf must be opt');

  // ORIGINAL-BUG P3-S07-R2-09:
  // Pressing digit '3' from cold options attempts to switch to tab 1 (KeywordMenu).
  // Without CollMain_loadRes having loaded DI_06, CSV_getByte @0x6a6b8 fails on null _pItemData[6].
  assert.throws(
    () => doc.dispatch('keydown', { key: '3', preventDefault() {}, stopPropagation() {}, target: null }),
    /CSV_getByte: unloaded _pItemData\[6\] \(DI_06\)/,
  );
  assert.equal(canvas.dataset.rop3TitleLeaf, 'opt', 'options leaf must remain open when shortcut aborts');
  // CSV_getByte @0x6a6e0 faults the guest. A second digit must not open TimeLine.
  doc.dispatch('keydown', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  assert.notEqual(canvas.dataset.rop3Leaf, 'timeline', 'a later digit must not run after the CSV_getByte fault');
  assert.equal(canvas.dataset.rop3State, 'faulted', 'the host stays in the faulted guest state');
  assert.match(canvas.dataset.rop3HostError ?? '', /CSV_getByte: unloaded _pItemData\[6\] \(DI_06\)/);
  const tapBefore = canvas.dataset.rop3SoftkeyTap;
  canvas.fire('pointerdown', 120, 200);
  assert.equal(canvas.dataset.rop3SoftkeyTap, tapBefore, 'a later pointer must not dispatch after the fault');
  await flushFrames(4);
  assert.equal(canvas.dataset.rop3State, 'faulted', 'the frame pump must not resume after the fault');
  assert.equal(canvas.dataset.rop3TitleLeaf, 'opt', 'the faulted options leaf stays where the fault left it');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-r2-10-pregame-timeline-key-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-r2-10-pregame-timeline-key-latch", async () => {
/**
 * S07-R2-10: Title-side TimeLine runs left/right, cancel and tab keys before its native Process latch
 *
 * Native evidence:
 * - TimeLine_KeyPressed @0x54180: accepts only when _iKeyCode == -9999;
 *   stores key and 64-bit press time. Only UP/DOWN and ASCII 2/8 call timeSetCurPage
 *   immediately at 0x541e8..0x54204. LR/CLR/1/3 do not act in KeyPressed.
 * - TimeLine_KeyProc @0x59f6c: Process dispatch table sends LR to 0x5a138 (charSetCurPage),
 *   CLR to 0x5a168 (DetailMenu_Close), 1/3 to 0x5a0bc (GameMenu_LeftRight).
 *   0x5a0e0..0x5a0ec clears the consumed key.
 * - TimeLine_KeyReleased @0x53f2c: unconditionally zeros press time and writes -9999 to
 *   the key, cancelling any non-directional key released before TimeLine_Proc calls KeyProc.
 *
 * Port rule:
 * - In title-side / pre-game TimeLine, a short LR/CLR/1/3 press released before a Process slice
 *   has no effect (cancelled by TimeLine_KeyReleased).
 * - A held press changes character/closes/switches tab during the next slice via TimeLine_KeyProc.
 * - While a key is latched, subsequent presses return 'latched'.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const root = fileURLToPath(new URL('..', __TESTS_URL));

class FakeContext {
  constructor(canvas) {
    this.canvas = canvas;
    this.calls = [];
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1;
    this.lineWidth = 1; this.textAlign = ''; this.font = '';
    this.imageSmoothingEnabled = false;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  beginPath(...a) { this._record('beginPath', a); }
  rect(...a) { this._record('rect', a); }
  clip(...a) { this._record('clip', a); }
  translate(...a) { this._record('translate', a); }
  scale(...a) { this._record('scale', a); }
  arc(...a) { this._record('arc', a); }
  fill(...a) { this._record('fill', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(...a) { this._record('putImageData', a); }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  append(...nodes) {
    for (const node of nodes) {
      if (!node) continue;
      node.parentNode = this;
      this.children.push(node);
      if (node.id && !ALL_ELEMENTS.includes(node)) ALL_ELEMENTS.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) { for (const child of [...this.children]) this.removeChild(child); this.append(...nodes); }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240; this.height = 400;
    this.dataset = {};
    this.ctx = new FakeContext(this);
  }
  getContext(kind) { return this.ctx; }
  fire(kind, x, y, extra = {}) {
    this.dispatch(kind, {
      clientX: x, clientY: y,
      offsetX: x, offsetY: y,
      pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {},
      target: null,
      ...extra,
    });
  }
}

class FakeDOM {
  constructor() {
    this.elements = new Map();
    this.listeners = new Map();
    this.body = new FakeElement('body');
  }
  createElement(tag) {
    const el = new FakeElement(tag);
    if (tag === 'canvas') return new FakeCanvas();
    return el;
  }
  getElementById(id) {
    if (id === 'game' || id === 'screen') return canvas;
    if (id === 'body') return this.body;
    if (!this.elements.has(id)) {
      const el = new FakeElement(id);
      this.elements.set(id, el);
    }
    return this.elements.get(id);
  }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
}

const doc = new FakeDOM();
const canvas = new FakeCanvas();
doc.elements.set('screen', canvas);
doc.body.append(canvas);

const RAF_QUEUE = [];
let rafNow = 100;
let wallNow = 1_800_000_000_000;
Date.now = () => wallNow;
globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};
globalThis.performance = { now: () => rafNow };

const store = new Map();
globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
globalThis.document = doc;
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)); },
  removeItem: (key) => { store.delete(key); },
};
globalThis.fetch = async (url) => {
  const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
  const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
  let data;
  try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(data.toString('utf-8')),
    arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  };
};
const imageDims = new Map();
{
  const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
  for (const image of man.images) imageDims.set(image.src, { w: image.width, h: image.height });
}
globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
globalThis.Image = class {
  constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
  set src(value) {
    const dims = imageDims.get(String(value));
    if (dims) { this.width = dims.w; this.height = dims.h; }
    queueMicrotask(() => this.onload?.());
  }
};
globalThis.Audio = class {
  constructor() { this.loop = false; this.volume = 1; this.src = ''; }
  pause() {}
  play() { return Promise.resolve(); }
};
globalThis.AudioContext = class {
  constructor() { this.state = 'running'; this.destination = {}; }
  createGain() { return { connect() {}, gain: { value: 1 } }; }
  createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null }; }
  decodeAudioData() { return Promise.resolve({ duration: 1, numberOfChannels: 1, sampleRate: 44100 }); }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
};
globalThis.window = globalThis;

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    wallNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    await settle(1);
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(20); frames += 20; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=6");
await bootPack3();

test('S07-R2-10: Title-side TimeLine latches LR, CLR, 1/3 and executes during Process slice', async () => {
  // New game → room 1 → System Quit → Options digits 1, 1. Tab 1 is the fatal shortcut.
  await reachPregameLeaf({ canvas, doc, flushFrames, driveUntil }, 'timeline');

  assert.equal(canvas.dataset.rop3Leaf, 'timeline', 'must open TimeLine (row 2)');
  assert.ok(canvas.dataset.rop3LeafExtra?.includes('char:0'), `initial timeline char must be 0, got ${canvas.dataset.rop3LeafExtra}`);

  // Test 1: Quick Right probe (keydown + keyup before slice)
  // TimeLine_KeyPressed latches the key; TimeLine_KeyReleased clears latch.
  // The character must NOT move immediately upon keydown.
  doc.dispatch('keydown', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {}, target: null });
  assert.ok(canvas.dataset.rop3LeafExtra?.includes('char:0'), 'quick right keydown must not move char immediately');

  doc.dispatch('keyup', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10); // Process slice runs over empty latch
  assert.ok(canvas.dataset.rop3LeafExtra?.includes('char:0'), 'quick right probe cancelled before slice must leave char at 0');

  // Test 2: Second key while latched returns 'latched'
  doc.dispatch('keydown', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {}, target: null });
  // Second key before release/slice:
  doc.dispatch('keydown', { key: 'ArrowLeft', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:timeline:timeline:key:left:latched', 'second key while latched must be blocked');

  // Test 3: Held Right key acts during next Process slice (TimeLine_KeyProc @0x59f6c)
  await flushFrames(10);
  assert.ok(canvas.dataset.rop3LeafExtra?.includes('char:1'), `held right key must advance char to 1 in slice, got ${canvas.dataset.rop3LeafExtra}`);
  doc.dispatch('keyup', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);

  // Test 4: Quick CLR probe (keydown + keyup before slice) must not close TimeLine
  doc.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3Leaf, 'timeline', 'keydown Escape must not close timeline immediately');
  doc.dispatch('keyup', { key: 'Escape', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3Leaf, 'timeline', 'quick Escape cancelled before slice must leave timeline open');

  // Test 5: Held CLR across slice closes TimeLine
  doc.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3Leaf, 'closed', 'held Escape must close timeline in slice');
  doc.dispatch('keyup', { key: 'Escape', preventDefault() {}, stopPropagation() {}, target: null });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-r2-10-timeline-publish-binding.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-r2-10-timeline-publish-binding", async () => {
/**
 * S07-R2-10: opening TimeLine must not require a host-only publisher binding.
 *
 * TimeLine_OnMsgOpen @0x54ef4 (@0x54f08 increments the counter, @0x54fac sets
 * paper 9) does not call the port's rop3NbPublish. C14 in
 * tests/app-rop3-host.test.js extracts rop3OpenLeaf without that binding.
 * The publication seam is optional: production still publishes when the
 * function exists, and the extraction opens the leaf instead of throwing.
 */


test('S07-R2-10: extracted rop3OpenLeaf(timeline) does not throw when rop3NbPublish is unbound', () => {
  const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
  const start = source.indexOf('    function rop3OpenLeaf(');
  const end = source.indexOf('    /** Same-tab key', start);
  assert.ok(start >= 0 && end > start, 'rop3OpenLeaf slice located');
  const game = { itemSlots: [], invenCnt: 29, timeLCnt: 29, swMissionBytes: [0, 0, 0], timeCharCurIdx: 0, timeTimeCurIdx: 0 };
  const shell = { leaf: null };
  const open = runInNewContext(`${source.slice(start, end)}\nrop3OpenLeaf;`, {
    canvas: { dataset: {} },
    rop3: { session: { game, world3: { cur: new Uint8Array(0x26) } } },
    rop3Shell: shell,
    incTimeLCntRoP3,
    rop3TimelineCursorDsc: () => 0,
    getTimeLineDsc() {},
    rop3ShellCatalog: () => null,
    nbTimeLineOpen: () => ({}),
    createPaperMachine: () => ({ changePaperState() {} }),
    rop3OptionCells: () => [],
    ROP3_LEAF_NATIVE: {},
    PAPER_OPEN_MOTIONS: {},
  });
  assert.equal(open('timeline', { fromMenu: true }), 'leaf:timeline');
  assert.equal(game.timeLCnt, 30, 'TimeLine_OnMsgOpen @0x54f08 still increments');
  assert.equal(shell.leaf.nb.view, 'timeline');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-r2-11-title-mission-pop.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-r2-11-title-mission-pop", async () => {
/**
 * S07-R2-11: Mission completion banners are suppressed in reachable title-side menus
 *
 * Native evidence:
 * - TimeLine_OnMsgOpen @0x54ef4 calls GameData_incTimeLCnt @0x4f080 before testing open mode or _bInGame;
 *   incrementing through 30 awards mission 8.
 * - GameData_setMissionSwitch @0x4eda4 calls MissionData_pushData @0x4edd4 unconditionally.
 * - MainFrame_Render @0x6e654 tail-calls MissionData_drawPop @0x6e674 regardless of installed element
 *   or _bInGame, painting the 21-frame mission clear banner over the active surface.
 *
 * Port defect:
 * - rop3MissionPopPaint returned early when !rop3GameStarted, dropping the banner entirely outside an active game session.
 *
 * Port fix:
 * - Remove the !rop3GameStarted gate from rop3MissionPopPaint, allowing mission completion banners to paint
 *   and composite over pre-game active frames (MainFrame_Render parity).
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const root = fileURLToPath(new URL('..', __TESTS_URL));

class FakeContext {
  constructor(canvas) {
    this.canvas = canvas;
    this.calls = [];
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1;
    this.lineWidth = 1; this.textAlign = ''; this.font = '';
    this.imageSmoothingEnabled = false;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  beginPath(...a) { this._record('beginPath', a); }
  rect(...a) { this._record('rect', a); }
  clip(...a) { this._record('clip', a); }
  translate(...a) { this._record('translate', a); }
  scale(...a) { this._record('scale', a); }
  arc(...a) { this._record('arc', a); }
  fill(...a) { this._record('fill', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(...a) { this._record('putImageData', a); }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  append(...nodes) {
    for (const node of nodes) {
      if (!node) continue;
      node.parentNode = this;
      this.children.push(node);
      if (node.id && !ALL_ELEMENTS.includes(node)) ALL_ELEMENTS.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) { for (const child of [...this.children]) this.removeChild(child); this.append(...nodes); }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240; this.height = 400;
    this.dataset = {};
    this.ctx = new FakeContext(this);
  }
  getContext() { return this.ctx; }
  fire(kind, x, y, extra = {}) {
    this.dispatch(kind, {
      clientX: x, clientY: y,
      offsetX: x, offsetY: y,
      pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {},
      target: null,
      ...extra,
    });
  }
}

class FakeDOM {
  constructor() {
    this.elements = new Map();
    this.listeners = new Map();
    this.body = new FakeElement('body');
  }
  createElement(tag) {
    const el = new FakeElement(tag);
    if (tag === 'canvas') return new FakeCanvas();
    return el;
  }
  getElementById(id) {
    if (id === 'game' || id === 'screen') return canvas;
    if (id === 'body') return this.body;
    if (!this.elements.has(id)) {
      const el = new FakeElement(id);
      this.elements.set(id, el);
    }
    return this.elements.get(id);
  }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
}

const doc = new FakeDOM();
const canvas = new FakeCanvas();
doc.elements.set('game', canvas);
doc.body.append(canvas);

const RAF_QUEUE = [];
let rafNow = 100;
let wallNow = 1_800_000_000_000;
Date.now = () => wallNow;
globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};
globalThis.performance = { now: () => rafNow };

const store = new Map();
globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
globalThis.document = doc;
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)); },
  removeItem: (key) => { store.delete(key); },
};
globalThis.fetch = async (url) => {
  const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
  const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
  let data;
  try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(data.toString('utf-8')),
    arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  };
};
const imageDims = new Map();
{
  const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
  for (const image of man.images) imageDims.set(image.src, { w: image.width, h: image.height });
}
globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
globalThis.Image = class {
  constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
  set src(value) {
    const dims = imageDims.get(String(value));
    if (dims) { this.width = dims.w; this.height = dims.h; }
    queueMicrotask(() => this.onload?.());
  }
};
globalThis.Audio = class {
  constructor() { this.loop = false; this.volume = 1; this.src = ''; }
  pause() {}
  play() { return Promise.resolve(); }
};
globalThis.AudioContext = class {
  constructor() { this.state = 'running'; this.destination = {}; }
  createGain() { return { connect() {}, gain: { value: 1 } }; }
  createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null }; }
  decodeAudioData() { return Promise.resolve({ duration: 1, numberOfChannels: 1, sampleRate: 44100 }); }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
};
globalThis.window = globalThis;

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    wallNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    await settle(1);
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(20); frames += 20; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=8");
await bootPack3();

test('S07-R2-11: Mission completion banner paints in pre-game / title side without active game session', async () => {
  // New game → room 1 → System Quit → Options digits 1, 1. Tab 1 is the fatal shortcut.
  await reachPregameLeaf({ canvas, doc, flushFrames, driveUntil }, 'timeline');
  assert.equal(canvas.dataset.rop3Leaf, 'timeline', 'must reach TimeLine tab 2');

  // TimeLine_OnMsgOpen @0x54ef4 calls GameData_incTimeLCnt @0x4f080 each time TimeLine opens.
  // Alternate between TimeLine and Options until TimeLine has been opened 29 times.
  // Opening 1 has already occurred.
  for (let i = 2; i <= 29; i += 1) {
    // In TimeLine, digit 3 shifts tab to Options
    doc.dispatch('keydown', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(4);
    doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(1);

    // In Options, digit 1 shifts tab to TimeLine
    doc.dispatch('keydown', { key: '1', preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(4);
    doc.dispatch('keyup', { key: '1', preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(1);
  }

  // Switch to Options
  doc.dispatch('keydown', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(4);
  doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(1);

  // 30th TimeLine open triggers mission 8
  doc.dispatch('keydown', { key: '1', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(2);
  doc.dispatch('keyup', { key: '1', preventDefault() {}, stopPropagation() {}, target: null });

  // On the next pump frame, rop3MissionPopSlice steps and paints the mission banner
  await flushFrames(3);

  // Assert banner is stepped and painted on canvas dataset
  assert.notEqual(canvas.dataset.rop3MissionPop, 'idle', 'mission pop machine must be active');
  assert.ok(canvas.dataset.rop3MissionPopPaint, 'canvas.dataset.rop3MissionPopPaint must be set when banner paints');
  const audit = JSON.parse(canvas.dataset.rop3MissionPopPaint);
  assert.ok(typeof audit === 'object' && audit !== null && typeof audit.painted === 'number', 'mission pop audit must record paint operations');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-r2-12-pregame-sys-save-keys.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-r2-12-pregame-sys-save-keys", async () => {
/**
 * S07-R2-12: Pre-game System save notices bypass native key ownership and Render-tail touch dismissal
 *
 * Native evidence:
 * - SysMenu_KeyPressed @0x59600:
 *   After moving-paper gate (_iPaperMot != 0x0d), routing table @0x5962c..0x5974c routes:
 *   CLR (-16) -> 0x59760/0x59764 DetailMenu_Close.
 *   1/3 (0x31/0x33) -> 0x59754..0x5975c GameMenu_LeftRight.
 *   UP/DOWN -> 0x5977c..0x59798 row move ((leaf.cursor + ...) % 4).
 *   None of these tests _iSaveStep: manual save notice is non-modal for keyboard navigation.
 * - SysMenu_Render @0x5700c:
 *   Only this owner calls SysMenu_ProcessSave @0x5703c once paper 0xd is settled.
 *   CLR/tab exit leaves the pending step parked (deferred = true), so no save is written to disk.
 * - SysMenu_OnMsgOpen @0x555cc:
 *   0x555f0/0x555f4 zeroes _iSaveStep = _iQuickSaveState = 0 on entry, discarding parked write (ORIGINAL-BUG P3-S06-19).
 * - SysMenu_checkTouchPoint @0x55cf8:
 *   When saveStep == 1, turns pending touch into OK at Render tail.
 *   At step 2, SysMenu_ProcessSave runs first, advances to step 1 (done), then checkTouchPoint consumes
 *   the pending touch in the SAME render.
 * - Digit 1/3 @0x59754 tail-call GameMenu_LeftRight @0x56318 with no save-step test.
 *   Leaving the owner parks the write, because only SysMenu_Render @0x5703c calls ProcessSave.
 * - SysMenu_select @0x56758 tests _iSaveStep on row 1 only. Help (r0==2 @0x5676c) still opens.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const root = fileURLToPath(new URL('..', __TESTS_URL));

class FakeContext {
  constructor(canvas) {
    this.canvas = canvas;
    this.calls = [];
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1;
    this.lineWidth = 1; this.textAlign = ''; this.font = '';
    this.imageSmoothingEnabled = false;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  beginPath(...a) { this._record('beginPath', a); }
  rect(...a) { this._record('rect', a); }
  clip(...a) { this._record('clip', a); }
  translate(...a) { this._record('translate', a); }
  scale(...a) { this._record('scale', a); }
  arc(...a) { this._record('arc', a); }
  fill(...a) { this._record('fill', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(...a) { this._record('putImageData', a); }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  append(...nodes) {
    for (const node of nodes) {
      if (!node) continue;
      node.parentNode = this;
      this.children.push(node);
      if (node.id && !ALL_ELEMENTS.includes(node)) ALL_ELEMENTS.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) { for (const child of [...this.children]) this.removeChild(child); this.append(...nodes); }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240; this.height = 400;
    this.dataset = {};
    this.ctx = new FakeContext(this);
  }
  getContext(kind) { return this.ctx; }
  fire(kind, x, y, extra = {}) {
    this.dispatch(kind, {
      clientX: x, clientY: y,
      offsetX: x, offsetY: y,
      pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {},
      target: null,
      ...extra,
    });
  }
}

class FakeDOM {
  constructor() {
    this.elements = new Map();
    this.listeners = new Map();
    this.body = new FakeElement('body');
  }
  createElement(tag) {
    const el = new FakeElement(tag);
    if (tag === 'canvas') return new FakeCanvas();
    return el;
  }
  getElementById(id) {
    if (id === 'game' || id === 'screen') return canvas;
    if (id === 'body') return this.body;
    if (!this.elements.has(id)) {
      const el = new FakeElement(id);
      this.elements.set(id, el);
    }
    return this.elements.get(id);
  }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
}

const doc = new FakeDOM();
const canvas = new FakeCanvas();
doc.elements.set('screen', canvas);
doc.body.append(canvas);

const RAF_QUEUE = [];
let rafNow = 100;
let wallNow = 1_800_000_000_000;
Date.now = () => wallNow;
globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};
globalThis.performance = { now: () => rafNow };

const store = new Map();
globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
globalThis.document = doc;
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)); },
  removeItem: (key) => { store.delete(key); },
};
globalThis.fetch = async (url) => {
  const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
  const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
  let data;
  try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(data.toString('utf-8')),
    arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  };
};
const imageDims = new Map();
{
  const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
  for (const image of man.images) imageDims.set(image.src, { w: image.width, h: image.height });
}
globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
globalThis.Image = class {
  constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
  set src(value) {
    const dims = imageDims.get(String(value));
    if (dims) { this.width = dims.w; this.height = dims.h; }
    queueMicrotask(() => this.onload?.());
  }
};
globalThis.Audio = class {
  constructor() { this.loop = false; this.volume = 1; this.src = ''; }
  pause() {}
  play() { return Promise.resolve(); }
};
globalThis.AudioContext = class {
  constructor() { this.state = 'running'; this.destination = {}; }
  createGain() { return { connect() {}, gain: { value: 1 } }; }
  createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null }; }
  decodeAudioData() { return Promise.resolve({ duration: 1, numberOfChannels: 1, sampleRate: 44100 }); }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
};
globalThis.window = globalThis;

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    wallNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    await settle(1);
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(20); frames += 20; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=9");
await bootPack3();

test('S07-R2-12: Pre-game System save notices follow native non-modal key ownership and touch dismissal', async () => {
  // New game → room 1 → System Quit → Options digit 1 then 3. Skips the fatal keyword tab.
  await reachPregameLeaf({ canvas, doc, flushFrames, driveUntil }, 'sys');
  assert.equal(canvas.dataset.rop3Leaf, 'sys', 'must open System menu (tab 4)');

  // Move cursor to row 1 (Save)
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:cursor:1', 'cursor must move to row 1 (Save)');

  // Activate Save row: starts manual save notice (step 2 / BUSY)
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:row:save', 'must activate save row');
  assert.equal(canvas.dataset.rop3MenuPopup, 'open', 'save popup must be open');
  assert.equal(canvas.dataset.rop3Quicksave, 'saving', 'quicksave must be in saving state');

  // Test 1: Non-modal key navigation during save notice
  // Native SysMenu_KeyPressed @0x59600 routes UD without testing _iSaveStep.
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:cursor:2', 'cursor must move to row 2 (Help) during save notice');

  doc.dispatch('keydown', { key: 'ArrowUp', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:cursor:1', 'cursor must move back to row 1 (Save)');

  // Test 2: CLR during save notice parks save and closes SysMenu
  // Native SysMenu_KeyPressed @0x59760 routes CLR to DetailMenu_Close without testing _iSaveStep.
  doc.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3Leaf, 'closed', 'CLR must close sys leaf to menu');
  assert.equal(canvas.dataset.rop3Menu, 'open', 'GameMenu must be open');

  // Test 3: Re-entering System cancels parked write (SysMenu_OnMsgOpen @0x555cc)
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3Leaf, 'sys', 'must re-open System menu');
  assert.equal(canvas.dataset.rop3MenuPopup, 'closed', 'parked save must be cancelled on SysMenu re-entry');

  // Move to Save row again and activate save
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3MenuPopup, 'open', 'save popup must be open again');
  assert.equal(canvas.dataset.rop3Quicksave, 'saving', 'quicksave must be saving');

  // Test 4: Late touch during step 2 (PROCESS) is deferred and closes notice at Render tail once done
  // Native SysMenu_checkTouchPoint @0x55cf8 runs AFTER SysMenu_ProcessSave.
  await flushFrames(1);
  assert.equal(canvas.dataset.rop3Quicksave, 'saving', 'must be in saving phase');

  canvas.fire('pointerdown', 120, 200);
  assert.equal(canvas.dataset.rop3SoftkeyTap, '120,200:leaf:quicksave:ok-hold:2', 'step 2 tap is retained until the completing render (S15-06)');

  // Advance frames: ProcessSave advances to DONE (1), then checkTouchPoint consumes pending touch in same render
  await flushFrames(5);
  assert.equal(canvas.dataset.rop3MenuPopup, 'closed', 'completed notice must be dismissed by deferred touch at Render tail');

  // SysMenu_KeyPressed @0x59754 -> GameMenu_LeftRight @0x56318, no _iSaveStep test.
  // Only SysMenu_Render @0x5703c calls SysMenu_ProcessSave @0x531e8, so leaving parks the write.
  // SysMenu_select @0x56758 tests that step on row 1 alone (Help is r0==2 @0x5676c).
  const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  const keyup = (k) => doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  const runKey = 'roomofprey3.save.run';
  assert.equal(canvas.dataset.rop3Leaf, 'sys', 'the notice dismissal leaves SysMenu open');
  key('Enter');
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:row:save', 'OK on the save row starts another manual notice');
  assert.equal(canvas.dataset.rop3Quicksave, 'saving');
  const runBefore = store.get(runKey) ?? null;
  key('1');
  keyup('1');
  assert.notEqual(canvas.dataset.rop3Leaf, 'sys', 'digit 1 leaves SysMenu while the notice is still saving');
  assert.notEqual(canvas.dataset.rop3SoftkeyTap, 'key:1:quicksave:3', 'digit 1 is not swallowed by the save notice');
  await flushFrames(4);
  assert.notEqual(canvas.dataset.rop3Quicksave, 'saved', 'four frames after leaving SysMenu do not finish the write');
  assert.equal(store.get(runKey) ?? null, runBefore, 'a parked manual save does not overwrite storage');

  // The parked notice is not the key owner, so digit 3 from Options returns to SysMenu.
  await flushFrames(10);
  key('3');
  keyup('3');
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3Leaf, 'sys', 'digit 3 from Options re-opens SysMenu');
  key('ArrowDown');
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:cursor:1');
  key('Enter');
  assert.equal(canvas.dataset.rop3Quicksave, 'saving', 'the save row arms a fresh manual notice');
  key('ArrowDown');
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:cursor:2', 'Help stays selectable during the notice');
  const runMid = store.get(runKey) ?? null;
  key('Enter');
  assert.notEqual(canvas.dataset.rop3SoftkeyTap, 'key:OK:leaf:quicksave:busy', 'OK on Help does not take the save-step gate');
  assert.equal(canvas.dataset.rop3TitleLeaf, 'help', 'pre-game Help opens while the manual notice is up');
  await flushFrames(4);
  assert.notEqual(canvas.dataset.rop3Quicksave, 'saved', 'Help is not SysMenu_Render, so ProcessSave stays parked');
  assert.equal(store.get(runKey) ?? null, runMid, 'OK on Help does not overwrite storage');

  // HelpMenu CLR @0x595a4 tails to MainMenu_OnMsgOpen(0) @0x595c0 when _bInGame==0.
  key('Escape');
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3TitleLeaf, 'closed', 'CLR exits Help back to title main menu');

  // Main menu owns subsequent input without any save-step intercept (0x70ffc, 0x71008, 0x71120)
  key('Enter');
  await flushFrames(10);
  assert.notEqual(canvas.dataset.rop3SoftkeyTap, 'key:OK:quicksave:3', 'Main menu OK must not be swallowed by parked quicksave');
  assert.equal(canvas.dataset.rop3TitleLeaf, 'opt', 'Main menu OK opens Options');

  key('ArrowDown');
  await flushFrames(5);
  assert.notEqual(canvas.dataset.rop3SoftkeyTap, 'key:down:quicksave:3', 'Main menu DOWN must not be swallowed by quicksave');

  // First-row tap on main menu
  canvas.fire('pointerdown', 120, 153);
  await flushFrames(5);
  assert.notEqual(canvas.dataset.rop3SoftkeyTap, '120,153:quicksave:ok-defer', 'Touch must not be intercepted by parked quicksave');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-r2-13-pregame-retained-touch-bank.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-r2-13-pregame-retained-touch-bank", async () => {
/**
 * S07-R2-13: Title-side TimeLine, System and Quit silently replace the APK's retained main-menu touch bank
 *
 * Native evidence:
 * - MainMenu_loadRes @0x711dc binds td/T_D_MM through stuInitWithResource @0x71280..0x71298.
 *   No out-of-game tab opener rebinds the bank to td/T_D_GM.
 * - TimeLine_OnMsgOpen @0x54ef4 sets page 0xc and attaches 0xd on the retained td/T_D_MM.
 *   (120, 220) returns act 15013 (selecting charStart+0, timeStart+4).
 * - SysMenu_OnMsgOpen @0x555cc sets pages 0x14/0x15 on td/T_D_MM.
 *   (120, 201) misses, and (120, 220) returns 15001 (tab 1, hitting unloaded keyword failure).
 * - QuitGame_OnMsgOpen @0x526e8 sets page 0x18 on td/T_D_MM.
 *   T_D_MM page 24 has sound option zones (15000..15003). QuitGame_checkTouchPoint accepts only
 *   15004..15006, so Yes/No/Cancel taps do nothing.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const root = fileURLToPath(new URL('..', __TESTS_URL));

class FakeContext {
  constructor(canvas) {
    this.canvas = canvas;
    this.calls = [];
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1;
    this.lineWidth = 1; this.textAlign = ''; this.font = '';
    this.imageSmoothingEnabled = false;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  beginPath(...a) { this._record('beginPath', a); }
  rect(...a) { this._record('rect', a); }
  clip(...a) { this._record('clip', a); }
  translate(...a) { this._record('translate', a); }
  scale(...a) { this._record('scale', a); }
  arc(...a) { this._record('arc', a); }
  fill(...a) { this._record('fill', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(...a) { this._record('putImageData', a); }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  append(...nodes) {
    for (const node of nodes) {
      if (!node) continue;
      node.parentNode = this;
      this.children.push(node);
      if (node.id && !ALL_ELEMENTS.includes(node)) ALL_ELEMENTS.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) { for (const child of [...this.children]) this.removeChild(child); this.append(...nodes); }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240; this.height = 400;
    this.dataset = {};
    this.ctx = new FakeContext(this);
  }
  getContext(kind) { return this.ctx; }
  fire(kind, x, y, extra = {}) {
    this.dispatch(kind, {
      clientX: x, clientY: y,
      offsetX: x, offsetY: y,
      pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {},
      target: null,
      ...extra,
    });
  }
}

class FakeDOM {
  constructor() {
    this.elements = new Map();
    this.listeners = new Map();
    this.body = new FakeElement('body');
  }
  createElement(tag) {
    const el = new FakeElement(tag);
    if (tag === 'canvas') return new FakeCanvas();
    return el;
  }
  getElementById(id) {
    if (id === 'game' || id === 'screen') return canvas;
    if (id === 'body') return this.body;
    if (!this.elements.has(id)) {
      const el = new FakeElement(id);
      this.elements.set(id, el);
    }
    return this.elements.get(id);
  }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
}

const doc = new FakeDOM();
const canvas = new FakeCanvas();
doc.elements.set('screen', canvas);
doc.body.append(canvas);

const RAF_QUEUE = [];
let rafNow = 100;
let wallNow = 1_800_000_000_000;
Date.now = () => wallNow;
globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};
globalThis.performance = { now: () => rafNow };

const store = new Map();
globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
globalThis.document = doc;
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)); },
  removeItem: (key) => { store.delete(key); },
};
globalThis.fetch = async (url) => {
  const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
  const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
  let data;
  try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(data.toString('utf-8')),
    arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  };
};
const imageDims = new Map();
{
  const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
  for (const image of man.images) imageDims.set(image.src, { w: image.width, h: image.height });
}
globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
globalThis.Image = class {
  constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
  set src(value) {
    const dims = imageDims.get(String(value));
    if (dims) { this.width = dims.w; this.height = dims.h; }
    queueMicrotask(() => this.onload?.());
  }
};
globalThis.Audio = class {
  constructor() { this.loop = false; this.volume = 1; this.src = ''; }
  pause() {}
  play() { return Promise.resolve(); }
};
globalThis.AudioContext = class {
  constructor() { this.state = 'running'; this.destination = {}; }
  createGain() { return { connect() {}, gain: { value: 1 } }; }
  createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null }; }
  decodeAudioData() { return Promise.resolve({ duration: 1, numberOfChannels: 1, sampleRate: 44100 }); }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
};
globalThis.window = globalThis;

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    wallNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    await settle(1);
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(20); frames += 20; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=10");
await bootPack3();

test('S07-R2-13: Title-side TimeLine, System and Quit retain td/T_D_MM touch bank', async () => {
  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };

  // New game → room 1 → System Quit → Options digits 1, 1. Tab 1 is the fatal shortcut.
  await reachPregameLeaf({ canvas, doc, flushFrames, driveUntil }, 'timeline');
  assert.equal(canvas.dataset.rop3Leaf, 'timeline', 'must open TimeLine');

  // Test 1: Title-side TimeLine reads td/T_D_MM pages 12/13.
  // Tap at (120, 220): on td/T_D_MM page 13, this returns act 15013 (charStart+0, timeStart+4).
  // At base with td/T_D_GM, it returned act 15016 (charStart+1, timeStart+1).
  await tap(120, 220);
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:timeline:timeline:tap:15013:cursor', 'TimeLine tap (120, 220) must resolve act 15013 in td/T_D_MM');

  // Navigate to Options (digit 3) then to System (digit 3)
  doc.dispatch('keydown', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  doc.dispatch('keydown', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3Leaf, 'sys', 'must open System menu');

  // Test 2: Title-side System menu reads td/T_D_MM pages 20/21.
  // (120, 201) in td/T_D_MM misses; in td/T_D_GM it was act 15005 (Resume).
  await tap(120, 201);
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:miss', 'System tap (120, 201) must miss in td/T_D_MM');

  // Test 3: Title-side Quit dialog reads td/T_D_MM page 24.
  // Move to Quit row (row 3) and activate
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3SysSub, 'quit', 'must open Quit dialog');

  // Tap (60, 270) (the Yes button in T_D_GM): in td/T_D_MM page 24, this misses / yields non-quit acts,
  // so Quit remains open without answering.
  await tap(60, 270);
  assert.equal(canvas.dataset.rop3SysSub, 'quit', 'Quit Yes tap (60, 270) must not activate in retained td/T_D_MM');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-r2-14-timeline-tab-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-r2-14-timeline-tab-touch", async () => {
/**
 * S07-R2-14: Touching a tab from title-side TimeLine throws because the GameMenu object is null
 *
 * Native evidence:
 * - TimeLine_checkTouchPoint @0x55fa4:
 *   The tab arm at 0x560cc..0x560e0 accepts acts 15000..15003.
 *   0x56200 calls GameMenu_isMovableSelect, 0x56210 calls GameMenu_select, and 0x56214 calls TimeLine_Release.
 *   In native, persistent _gameMenu is a valid global menu structure.
 *   In the port, rop3PreGameSelectTab sets rop3Shell.menu = null.
 *   rop3NbTap dereferenced rop3Shell.menu.tab and menu.box.tab unconditionally,
 *   throwing TypeError: Cannot set properties of null (setting 'tab').
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const root = fileURLToPath(new URL('..', __TESTS_URL));

class FakeContext {
  constructor(canvas) {
    this.canvas = canvas;
    this.calls = [];
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1;
    this.lineWidth = 1; this.textAlign = ''; this.font = '';
    this.imageSmoothingEnabled = false;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  beginPath(...a) { this._record('beginPath', a); }
  rect(...a) { this._record('rect', a); }
  clip(...a) { this._record('clip', a); }
  translate(...a) { this._record('translate', a); }
  scale(...a) { this._record('scale', a); }
  arc(...a) { this._record('arc', a); }
  fill(...a) { this._record('fill', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(...a) { this._record('putImageData', a); }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  append(...nodes) {
    for (const node of nodes) {
      if (!node) continue;
      node.parentNode = this;
      this.children.push(node);
      if (node.id && !ALL_ELEMENTS.includes(node)) ALL_ELEMENTS.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) { for (const child of [...this.children]) this.removeChild(child); this.append(...nodes); }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240; this.height = 400;
    this.dataset = {};
    this.ctx = new FakeContext(this);
  }
  getContext(kind) { return this.ctx; }
  fire(kind, x, y, extra = {}) {
    this.dispatch(kind, {
      clientX: x, clientY: y,
      offsetX: x, offsetY: y,
      pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {},
      target: null,
      ...extra,
    });
  }
}

class FakeDOM {
  constructor() {
    this.elements = new Map();
    this.listeners = new Map();
    this.body = new FakeElement('body');
  }
  createElement(tag) {
    const el = new FakeElement(tag);
    if (tag === 'canvas') return new FakeCanvas();
    return el;
  }
  getElementById(id) {
    if (id === 'game' || id === 'screen') return canvas;
    if (id === 'body') return this.body;
    if (!this.elements.has(id)) {
      const el = new FakeElement(id);
      this.elements.set(id, el);
    }
    return this.elements.get(id);
  }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
}

const doc = new FakeDOM();
const canvas = new FakeCanvas();
doc.elements.set('screen', canvas);
doc.body.append(canvas);

const RAF_QUEUE = [];
let rafNow = 100;
let wallNow = 1_800_000_000_000;
Date.now = () => wallNow;
globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};
globalThis.performance = { now: () => rafNow };

const store = new Map();
globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
globalThis.document = doc;
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)); },
  removeItem: (key) => { store.delete(key); },
};
globalThis.fetch = async (url) => {
  const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
  const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
  let data;
  try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(data.toString('utf-8')),
    arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  };
};
const imageDims = new Map();
{
  const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
  for (const image of man.images) imageDims.set(image.src, { w: image.width, h: image.height });
}
globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
globalThis.Image = class {
  constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
  set src(value) {
    const dims = imageDims.get(String(value));
    if (dims) { this.width = dims.w; this.height = dims.h; }
    queueMicrotask(() => this.onload?.());
  }
};
globalThis.Audio = class {
  constructor() { this.loop = false; this.volume = 1; this.src = ''; }
  pause() {}
  play() { return Promise.resolve(); }
};
globalThis.AudioContext = class {
  constructor() { this.state = 'running'; this.destination = {}; }
  createGain() { return { connect() {}, gain: { value: 1 } }; }
  createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null }; }
  decodeAudioData() { return Promise.resolve({ duration: 1, numberOfChannels: 1, sampleRate: 44100 }); }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
};
globalThis.window = globalThis;

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    wallNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    await settle(1);
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(20); frames += 20; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=11");
await bootPack3();

test('S07-R2-14: Touching a tab from title-side TimeLine dispatches tab 0 without null dereference', async () => {
  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };

  // New game → room 1 → System Quit → Options digits 1, 1. Tab 1 is the fatal shortcut.
  await reachPregameLeaf({ canvas, doc, flushFrames, driveUntil }, 'timeline');
  assert.equal(canvas.dataset.rop3Leaf, 'timeline', 'must open TimeLine');

  // Tap tab 0 (CharMenu) at (40, 20): this returns act 15000 (tab 0).
  // At base without null menu handling, this threw TypeError: Cannot set properties of null (setting 'tab').
  await tap(40, 20);

  // Tab 0 opens CharMenu in collection view
  assert.equal(canvas.dataset.rop3MenuTab, '0', 'menu tab must be set to 0');
  assert.equal(canvas.dataset.rop3CollectionView, 'CharMenu', 'CharMenu must be opened');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-startconfirm-native-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-startconfirm-native-render", async () => {
/** S07-08: Start confirmations and result cards retain native animated scene and draw effects.
 *
 * Native evidence:
 * - StartMenu_RenderCommon @ 0x8e9e0: GameMenu_drawDefaultBg at 0x8e9ec; paper-ready gate (0x11) at 0x8ea00;
 *   MainMenu_drawTitle at 0x8ea10; subtitle, read-data (blend 3) and Yes/No draw with CMEFF cursor.
 * - RestartQ_Render @ 0x8e590: Background/paper gate at 0x8e59c..0x8e5b4; title at 0x8e5c0 and Yes/No pop.
 * - InitComp_Render @ 0x8e384: Background, paper gate, title, MainMenu_drawOkPop at 0x8e41c.
 * - RestartSaved_Render @ 0x8e42c: Background/paper/title and MainMenu_drawOkPop at 0x8e4c4.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));

async function createBoot() {
  const base = path.join(ROOT, 'public', 'assets3');
  assert.ok(fs.existsSync(path.join(base, 'manifest.json')), 'assets3 must be staged');
  const fetchJson = async (n) => JSON.parse(fs.readFileSync(path.join(base, n), 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(path.join(base, 'manifest.json'), 'utf8'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle]); },
    drawImage(img, x, y) { ops.push(['drawImage', img.__id ?? 'unknown', x, y]); },
    fillText(text, x, y) { ops.push(['fillText', text, x, y, this.fillStyle]); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  const renderer = {
    ctx,
    ops,
    createBitmapFont() { return null; },
    getCanvas() { return ctx; },
    async loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', splash: false,
  });
  return { boot, renderer, ops };
}

test('S07-08: boot.paintStartConfirm renders native animated scene, paper, title, read-data blend 3, and CMEFF cursor', async () => {
  const { boot } = await createBoot();

  assert.equal(typeof boot.paintStartConfirm, 'function', 'boot must expose paintStartConfirm');

  const kinds = ['restart', 'continue', 'gameinit', 'restartQ', 'restartSaved', 'initComp'];
  for (const kind of kinds) {
    const res = await boot.paintStartConfirm({
      kind,
      yesNoSel: 1,
      mainSel: 0,
      readData: { hasKg: true, floor: 3, roomTitle: 'Hall', charName: 'Kim', timeText: '00:10:05' },
    });
    assert.ok(res?.audit, `${kind}: must produce an audit`);
    const kindsSeen = res.audit.map((a) => a.kind);

    // 1. Animated background (TITLE sprite action 6)
    assert.ok(kindsSeen.includes('sprite'), `${kind}: draws must include sprites`);
    const titleBg = res.audit.find((a) => a.kind === 'sprite' && a.sprite === 'TITLE' && a.action === 6);
    assert.ok(titleBg, `${kind}: must include TITLE action 6 background sprite`);

    // 2. Ready paper (GMP sprite)
    const paperSprite = res.audit.find((a) => a.kind === 'sprite' && a.sprite === 'GMP');
    assert.ok(paperSprite, `${kind}: must include GMP paper sprite`);

    // 3. Main-menu title art (i/MGR_MM child)
    const mmTitle = res.audit.find((a) => a.kind === 'gbm');
    assert.ok(mmTitle, `${kind}: must include i/MGR_MM title art`);

    // 4. Animated CMEFF cursor
    const cmeff = res.audit.find((a) => a.kind === 'sprite' && a.sprite === 'CMEFF');
    assert.ok(cmeff, `${kind}: must include CMEFF cursor sprite`);

    // 5. Read-data blend mode 3 and dmDrawRectRGB stroke border for data screens
    if (['restart', 'continue', 'gameinit'].includes(kind)) {
      const blendOp = res.audit.find((a) => a.kind === 'fillBlend' && a.mode === 3);
      assert.ok(blendOp, `${kind}: read-data must use blend mode 3 (DM_FillRectBlendingRGB @0x8e6c8)`);
      const strokeRect = res.audit.find((a) => a.kind === 'rectOutline' && a.w === 0xbc && a.h === 0x2e);
      assert.ok(strokeRect, `${kind}: read-data border must use dmDrawRectRGB 188x46 @0x8e6f4`);

      // 6. Top label anchor 1 (centered at CX+3 @0x8e800 / @0x8e8e0)
      const topLabel = res.audit.find((a) => a.kind === 'hftext' && a.x === 123 && a.y === 168);
      assert.equal(topLabel?.anchor, 1, `${kind}: top label must have anchor 1 @0x8e800`);
    }

    // 7. Body text centered at bodyY with anchor 1 (HF_DrawTextAnchorH2 @0x6f25c / @0x6f330)
    const bodyPage = res.audit.find((a) => a.kind === 'hfwrap');
    assert.ok(bodyPage, `${kind}: must have hfwrap body`);
    assert.equal(bodyPage.x, 120, `${kind}: body text must be centered at CX 120`);
    assert.equal(bodyPage.anchor, 1, `${kind}: body text must use anchor 1`);
    const expectedBodyY = ['restart', 'continue', 'gameinit'].includes(kind) ? 222 : kind === 'restartQ' ? 195 : kind === 'restartSaved' ? 193 : 185;
    assert.equal(bodyPage.y, expectedBodyY, `${kind}: body text must be at bodyY ${expectedBodyY}`);

    // 8. Result OK outline 0x37322a (@0x6f34c)
    if (kind === 'restartSaved' || kind === 'initComp') {
      const okText = res.audit.find((a) => a.kind === 'hftext' && a.x === 120 && a.y === 265);
      assert.equal(okText?.outline, 0x37322a, `${kind}: result OK outline must be 0x37322a`);
    }
  }

  // 6. Stepping frames animates CMEFF cursor
  boot.startMenuMoved();
  const f1 = await boot.paintStartConfirm({ kind: 'continue', yesNoSel: 1, mainSel: 0 });
  const f2 = await boot.paintStartConfirm({ kind: 'continue', yesNoSel: 1, mainSel: 0 });
  const cm1 = f1.audit.find((a) => a.kind === 'sprite' && a.sprite === 'CMEFF');
  const cm2 = f2.audit.find((a) => a.kind === 'sprite' && a.sprite === 'CMEFF');
  assert.notEqual(cm1.cell, cm2.cell, 'CMEFF cursor cell must advance on successive frames');
});

test('S07-08: UI adapter tick calls titleNative.paintConfirm during confirm/message phases', async () => {
  const confirmPaints = [];
  const titleNative = {
    paint: () => 'title',
    key: () => 'menu',
    openStart: () => {},
    paintStart: () => ({ audit: [] }),
    paintMenu: () => ({ audit: [] }),
    paintConfirm: (opts) => {
      confirmPaints.push(opts);
      return { audit: [] };
    },
  };
  const title = createRoP3TitleAdapter({
    canvas: { dataset: {} },
    session: { titleOnPhase: () => {}, titleHasSave: () => true },
    titleNative,
    touch: () => ({}),
    content: () => ({ textBanks: {} }),
    assets: () => null,
  });

  title.mount();
  // Open main menu -> start menu -> continue confirmation
  title.openMainMenu();
  title.handleKey('OK'); // open start menu
  title.handleKey('OK'); // open continue confirm

  assert.equal(title.status().phase, 'confirm', 'phase must be confirm');

  // tick() must drive the native confirm painter
  title.tick(50);
  await new Promise((r) => setTimeout(r, 10));

  assert.ok(confirmPaints.length >= 1, 'tick() must invoke titleNative.paintConfirm during confirm phase');
  assert.equal(confirmPaints[0].kind, 'continue', 'confirm kind must be continue');
});

test('S07-08: centered text origin matches native HF_GetWidth2 (sl = 1 initialization @0x62e64)', async () => {
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'content.json'), 'utf8'));
  const fontGlyphs = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'font-glyphs.json'), 'utf8'));
  const rawFont = createBitmapFont(fontGlyphs);

  const drawCalls = [];
  const font = {
    font: rawFont,
    layout: layoutRoP3Text,
    drawPage: (ctx, f, page, originX, originY, opts) => {
      drawCalls.push({ page, originX, originY });
      return drawRoP3Page(ctx, f, page, originX, originY, opts);
    },
  };
  const ctx = {
    fillStyle: '',
    fillRect() {},
  };

  // 1. Shipped first restart/continue line: bank 5 (t/T_MAINM), entry 6
  // Native HF_GetWidth2 @0x62e3c returns 144 (advance sum 143 + 1), drawing at 120 - (144 >> 1) = 48.
  const restartText = content.textBanks['t/T_MAINM'].entries[6];
  paintRoP3HfPage(ctx, {
    kind: 'hfpage',
    text: restartText,
    x: 120,
    y: 222,
    w: 220,
    lines: 4,
    from: 0,
    color: 0x37322a,
    anchor: 1,
  }, font);

  assert.equal(drawCalls.length, 2);
  assert.equal(drawCalls[0].originX, 48, 'first restart body line must draw at native X=48 (HF_GetWidth2 advance 143 + 1)');
  assert.equal(drawCalls[0].originY, 222);

  // 2. Shipped no-save label: bank 5 (t/T_MAINM), entry 42
  // Native HF_GetWidth2 @0x62e3c returns 56 (advance sum 55 + 1), drawing at 123 - (56 >> 1) = 95.
  drawCalls.length = 0;
  const noSaveText = content.textBanks['t/T_MAINM'].entries[42];
  paintRoP3HfText(ctx, {
    kind: 'hftext',
    text: noSaveText,
    x: 123,
    y: 168,
    color: 0xd2cbbd,
    anchor: 1,
  }, font);

  assert.equal(drawCalls.length, 1);
  assert.equal(drawCalls[0].originX, 95, 'no-save label must draw at native X=95 (HF_GetWidth2 advance 55 + 1)');
  assert.equal(drawCalls[0].originY, 168);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-title-bgm-timing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-title-bgm-timing", async () => {
/** S07-05: Title BGM starts on the first Title_Render frame, not at mount.
 *
 * Native evidence:
 * - Title_SetElementFunc @ 0x3fb1c: 0x3fb48 bl SM_loadBgSoundClip(0) only loads clip 0.
 * - Title_Render @ 0x3ff88: @0x3ff94 ldrb MainFrame[+4]; beq 0x402b0: mov r0, #1;
 *   bl SM_PlayBg (0x8a564); strb 1, [MainFrame, #4] — BGM starts only on the first
 *   title frame after splash sequence (MainFrame[+4] latch).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));

async function createHarness(appFile = 'src/packs/rop3/index.js') {
  const base = path.join(ROOT, 'public', 'assets3');
  assert.ok(fs.existsSync(path.join(base, 'manifest.json')), 'assets3 must be staged');
  const fetchJson = async (n) => JSON.parse(fs.readFileSync(path.join(base, n), 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(path.join(base, 'manifest.json'), 'utf8'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle]); },
    drawImage(img, x, y) { ops.push(['drawImage', img.__id ?? 'unknown', x, y]); },
    fillText(text, x, y) { ops.push(['fillText', text, x, y, this.fillStyle]); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  const renderer = {
    ctx,
    ops,
    createBitmapFont() { return null; },
    getCanvas() { return ctx; },
    async loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };

  const canvasEl = { dataset: {} };
  const audioIntents = [];
  const baseAudio = createRoP3AudioAdapter(canvasEl, () => ({
    play() {}, pause() {}, load() {}, addEventListener() {}, removeEventListener() {},
  }), async () => new ArrayBuffer(0));

  const audioAdapter = {
    ...baseAudio,
    handle(event) {
      audioIntents.push(event);
      return baseAudio.handle(event);
    },
  };

  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', splash: true,
  });

  // Extract production titleOnPhase and titleNative from src/app.js
  const appSrc = fs.readFileSync(path.join(ROOT, appFile), 'utf8');

  // Extract pack-3 titleOnPhase body
  const phaseMatch = appSrc.match(/titleOnPhase\(phase,\s*opts\)\s*\{([\s\S]*?)\n\s{6}\},/);
  assert.ok(phaseMatch, 'pack 3 titleOnPhase must be present in src/app.js');

  let rop3TitleObserved = null;
  const rop3Host = { audio: audioAdapter };
  const canvas = canvasEl;
  // Construct titleOnPhase function from app.js source
  const titleOnPhase = new Function(
    'phase', 'opts', 'rop3Host', 'canvas', 'rop3TitleObserved',
    phaseMatch[1]
  ).bind(null);

  const hostSession = {
    titleOnPhase: (phase, opts) => titleOnPhase(phase, opts, rop3Host, canvas, rop3TitleObserved),
    titleHasSave: () => false,
    titleActivate: () => {},
  };

  // Extract titleNative from src/app.js
  const nativeMatch = appSrc.match(/titleNative:\s*\{([\s\S]*?)\n\s{6}\},/);
  assert.ok(nativeMatch, 'titleNative must be present in src/app.js');
  const makeTitleNative = new Function(
    'rop3', 'rop3Host', 'canvas',
    `return { ${nativeMatch[1]} };`
  );
  const titleNative = makeTitleNative(boot, rop3Host, canvas);

  return { boot, audioAdapter, audioIntents, canvasEl, hostSession, titleNative };
}

test('S07-05: Title BGM does not play at mount; plays only on first non-splash Title frame', async () => {
  const { boot, audioIntents, canvasEl, hostSession, titleNative } = await createHarness('src/packs/rop3/index.js');

  const title = createRoP3TitleAdapter({
    canvas: canvasEl,
    session: hostSession,
    titleNative,
    touch: () => ({}),
    content: () => ({ textBanks: {} }),
    assets: () => null,
  });

  // 1. Mount must be silent
  title.mount();
  assert.equal(
    audioIntents.filter((e) => e.type === 'title' && e.phase === 'enter').length,
    0,
    'Title BGM must not start at mount'
  );

  // 2. Painting during splash (111 frames) must remain silent
  let splashCount = 0;
  while (boot.splashPhase() !== null) {
    boot.stepMainFrame(); // MainFrame_Process @ 0x6e4d8 before Render @ 0x6e514
    const r = await titleNative.paint();
    assert.equal(r, 'splash');
    splashCount += 1;
    assert.equal(
      audioIntents.filter((e) => e.type === 'title' && e.phase === 'enter').length,
      0,
      `Title BGM must not start during splash frame ${splashCount}`
    );
  }
  assert.equal(splashCount, 111, 'splash must run exactly 111 frames');

  // 3. First non-splash frame triggers Title BGM
  boot.stepMainFrame();
  const titleResult = await titleNative.paint();
  assert.equal(titleResult, 'title', 'first frame after splash must be title');
  const enterEvents = audioIntents.filter((e) => e.type === 'title' && e.phase === 'enter');
  assert.equal(enterEvents.length, 1, 'Title BGM must start on the first Title frame');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-title-keypad-skip.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-title-keypad-skip", async () => {
/** S07-V01: Native keypad digits cannot skip or activate the title through the browser host.
 *
 * Native evidence:
 * - Title_KeyPressed @ 0x3ff44:
 *   The key code is not tested: motion 0 calls Title_changeSprMot(1) @0x3ff70,
 *   motions 1..4 call Title_changeSprMot(5) @0x3ff78, and motion 5 branches
 *   to Title_goNextState @0x3ff6c.
 * - MainActivity.toWipiKey @ DEX code-item 0x3d634:
 *   Independent DEX interpreter maps Android keycodes to ASCII characters:
 *   KEYCODE_0..9 -> ASCII '0'..'9' (0x30..0x39), KEYCODE_STAR -> 0x2a,
 *   KEYCODE_POUND -> 0x23. All are valid APK phone inputs.
 */

const root = fileURLToPath(new URL('..', __TESTS_URL));

class FakeContext {
  constructor(canvas) {
    this.canvas = canvas;
    this.calls = [];
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1;
    this.lineWidth = 1; this.textAlign = ''; this.font = '';
    this.imageSmoothingEnabled = false;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  beginPath(...a) { this._record('beginPath', a); }
  rect(...a) { this._record('rect', a); }
  clip(...a) { this._record('clip', a); }
  translate(...a) { this._record('translate', a); }
  scale(...a) { this._record('scale', a); }
  arc(...a) { this._record('arc', a); }
  fill(...a) { this._record('fill', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(...a) { this._record('putImageData', a); }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  append(...nodes) {
    for (const node of nodes) {
      if (!node) continue;
      node.parentNode = this;
      this.children.push(node);
      if (node.id && !ALL_ELEMENTS.includes(node)) ALL_ELEMENTS.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) { for (const child of [...this.children]) this.removeChild(child); this.append(...nodes); }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240;
    this.height = 400;
    this.dataset = {};
    this.context2d = new FakeContext(this);
  }
  getContext() { return this.context2d; }
  fire(kind, x, y) {
    this.dispatch(kind, {
      clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {}, target: null,
    });
  }
}

const RAF_QUEUE = [];
let rafNow = 0;

globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};

const canvas = new FakeCanvas();
const body = new FakeElement('body');
const elements = new Map();
const docListeners = new Map();
const doc = {
  addEventListener(kind, fn) { if (!docListeners.has(kind)) docListeners.set(kind, []); docListeners.get(kind).push(fn); },
  removeEventListener(kind, fn) { const list = docListeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); },
  dispatch(kind, event = {}) { for (const fn of [...(docListeners.get(kind) ?? [])]) fn(event); },
  getElementById(id) {
    if (id === 'game') return canvas;
    if (id === 'body') return body;
    if (!elements.has(id)) {
      const hit = ALL_ELEMENTS.find((el) => el.id === id);
      if (hit) elements.set(id, hit);
      else { const created = new FakeElement(id); ALL_ELEMENTS.push(created); elements.set(id, created); }
    }
    return elements.get(id);
  },
  createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
  createTextNode: (text) => ({ text, parentNode: null }),
  hidden: false,
  body,
  exitFullscreen: () => Promise.resolve(),
  fullscreenElement: null,
  documentElement: { requestFullscreen: () => Promise.resolve() },
  activeElement: null,
};
const store = new Map();

globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
globalThis.document = doc;
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)); },
  removeItem: (key) => { store.delete(key); },
};
globalThis.fetch = async (url) => {
  const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
  const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
  let data;
  try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(data.toString('utf-8')),
    arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  };
};
const imageDims = new Map();
{
  const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
  for (const image of man.images) imageDims.set(image.src, { w: image.width, h: image.height });
}
globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
globalThis.Image = class {
  constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
  set src(value) {
    const dims = imageDims.get(String(value));
    if (dims) { this.width = dims.w; this.height = dims.h; }
    queueMicrotask(() => this.onload?.());
  }
};
globalThis.Audio = class {
  constructor() { this.loop = false; this.volume = 1; this.src = ''; }
  pause() {}
  play() { return Promise.resolve(); }
};
globalThis.AudioContext = class {
  constructor() { this.state = 'running'; this.destination = {}; }
  createGain() { return { connect() {}, gain: { value: 1 } }; }
  createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null }; }
  decodeAudioData() { return Promise.resolve({ duration: 1, numberOfChannels: 1, sampleRate: 44100 }); }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
};
globalThis.window = globalThis;

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    await settle(1);
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(20); frames += 20; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=14");
await bootPack3();

test('S07-V01: Native keypad digits skip and activate title screen to main menu', async () => {
  await driveUntil(() => canvas.dataset.rop3AudioBgm === 'bgm:0', 600, 'title active and bgm playing');
  assert.equal(canvas.dataset.rop3TitlePhase, 'title', 'title screen mounted');

  // 1. Press unmapped keypad digit '1' (0x31) during title motion 0 (intro).
  // Native Title_KeyPressed @0x3ff44 advances motion 0 to motion 1 (idle).
  doc.dispatch('keydown', { key: '1', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(2);
  assert.equal(canvas.dataset.rop3SoftkeyTap, 'key:1:title:title-key',
    `digit 1 must skip intro motion to idle, got: ${canvas.dataset.rop3SoftkeyTap}`);

  // 2. Press digit '1' during motion 1 (idle).
  // Native Title_KeyPressed advances motion 1 to motion 5 (exit animation).
  doc.dispatch('keydown', { key: '1', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(2);
  assert.equal(canvas.dataset.rop3SoftkeyTap, 'key:1:title:title-key',
    `digit 1 must advance idle motion to exit, got: ${canvas.dataset.rop3SoftkeyTap}`);

  // 3. Press digit '1' during motion 5 (exit).
  // S07-R2-02: Native Title_KeyPressed branches to Title_goNextState, installing LoadFrame(5)
  doc.dispatch('keydown', { key: '1', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3SoftkeyTap, 'key:1:title:loader',
    `digit 1 on exit motion installs LoadFrame(5) loader, got: ${canvas.dataset.rop3SoftkeyTap}`);
  await flushFrames(5);
  assert.equal(canvas.dataset.rop3TitlePhase, 'menu', 'main menu active after LoadFrame_Process');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
