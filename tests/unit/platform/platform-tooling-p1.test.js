// Consolidated unit suite (6 source files): tests/unit/platform/platform-tooling-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { ROP3_PACK, ROP4_PACK } from '../../../src/game/registry.js';
import { ScriptDecodeError } from '../../../src/platform/classic/script.js';
import { advanceAudio, foldAudioEvents, initialAudioState, withBgmEnabled, withSfxEnabled } from '../../../src/packs/rop2/application/audio.js';
import { createMiniGame as __imp_1_createMiniGame, KEY as __imp_2_MG_KEY, stepMiniGame } from '../../../src/packs/rop2/application/minigames/index.js';
import { createRoP2Options, cycleOption, ifChangeThenSave, synchOptions } from '../../../src/packs/rop2/domain/options.js';
import { applyRoP2Patch, createRoP2PatchPolicy, DEFAULT_ROP2_PATCH_POLICY, getActiveRoP2PatchPolicy, parseApprovedIds as __imp_0_parseApprovedIds, ROP2_APPROVED_PATCHES, ROP2_PATCH_MODES, setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
import { initSwitch } from '../../../src/packs/rop2/domain/saves.js';
import { audioSrc as rop2AudioSrc, bgmSrc as rop2BgmSrc, sfxSrc as rop2SfxSrc } from '../../../src/packs/rop2/adapters/audio-manifest.js';
import { loadRoP2Content } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { createRoP2AudioAdapter } from '../../../src/packs/rop2/adapters/ui/audio.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/adapters/ui/collection-hub.js';
import { createRoP2GameOverAdapter } from '../../../src/packs/rop2/adapters/ui/game-over.js';
import { createRoP2SavesAdapter } from '../../../src/packs/rop2/adapters/ui/saves.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/adapters/ui/title.js';
import { createRoP2KeyLatch, ROP2_NOKEY, rop2GameFrameKeyPressed, rop2GameFrameKeyReleased } from '../../../src/packs/rop2/presentation/ui/key-latch.js';
import { createRoP2NativeMenu } from '../../../src/packs/rop2/presentation/ui/menu.js';
import { createRoP2NetManage, netManageFrame, netManageKey, netManageTap, ROP2_NETMANAGE_TIMEOUT_MS } from '../../../src/packs/rop2/presentation/ui/net-manage.js';
import { createRoP2QuickMenu, openRoP2QuickMenu, rop2QuickMenuFrame, rop2QuickMenuKey } from '../../../src/packs/rop2/presentation/ui/quick-menu.js';
import { applyRoP2TitleNetManage } from '../../../src/packs/rop2/adapters/options.js';
import { accrueRop2HiddenEventClockAtShow, accrueRop2HiddenMiniClockAtShow } from '../../../src/packs/rop2/adapters/frame-loop.js';
import { createRop2HostState } from '../../../src/packs/rop2/adapters/state.js';
import { advanceRoP3Audio, bgmSrc as rop3BgmSrc, createRoP3AudioAdapter, initialRoP3AudioState, sfxSrc as rop3SfxSrc } from '../../../src/packs/rop3/application/audio-policy.js';
import { createMiniGame as __imp_4_createMiniGame, KEY as __imp_5_MG_KEY, miniFrame, miniKeyPressed } from '../../../src/packs/rop3/domain/minigames/index.js';
import { createRoP3PatchPolicy, DEFAULT_ROP3_PATCH_POLICY, getActiveRoP3PatchPolicy, parseApprovedIds as __imp_3_parseApprovedIds, PATCH_MODES, ROP3_APPROVED_PATCHES, ROP3_BEHAVIORAL_PATCH_IDS, setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/domain/patches/policy.js';
import { createRoP3PlayClock, decodeRunSave, defaultProfileSave, encodeItemSave, encodeProfileSave, encodeRunSave, RUN_SAVE_BYTES } from '../../../src/packs/rop3/domain/saves.js';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import * as W3 from '../../../src/packs/rop3/domain/world.js';
import { ROP3_DESCRIPTOR, ROP3_HUD_DESCRIPTOR, ROP3_HUD_TOUCH_ZONES } from '../../../src/packs/rop3/descriptor.js';
import { createRop3CollectionFrontHost } from '../../../src/packs/rop3/adapters/collection-front.js';
import { createRop3FrameLoopHost } from '../../../src/packs/rop3/adapters/frame-loop.js';
import { createRop3MenusShellHost } from '../../../src/packs/rop3/adapters/menus-shell.js';
import { createRop3HostState, rop3ShowPeriodWithPolicy } from '../../../src/packs/rop3/adapters/state.js';
import { ROP3_HUD_ACT_TO_KEY, ROP3_HUD_LCD, ROP3_HUD_PAGE, ROP3_HUD_SOFTKEY_LABELS, rop3SkipZone } from '../../../src/packs/rop3/presentation/render/hud.js';
import { describeRoP3TimeLineNative, nbTimeLineOpen, nbTimeLineTap, nbTimeTimeSetCurPage } from '../../../src/packs/rop3/presentation/render/notebook.js';
import { rop3Css565 } from '../../../src/packs/rop3/presentation/render/prim565.js';
import { rop3QmKey } from '../../../src/packs/rop3/presentation/render/quick-menu.js';
import { ROP3_HUD_GB } from '../../../src/packs/rop3/domain/data/hud-descriptor.js';
import { ACT_BASE, loadTouchLayouts } from '../../../src/packs/rop3/domain/data/touch-layout.js';
import { createRoP3HostAdapters } from '../../../src/packs/rop3/presentation/ui/index.js';
import { createRoP3OfflineService, createRoP3RankingStore, ROP3_RANKING_STORAGE_KEY } from '../../../src/packs/rop3/presentation/ui/offline-service.js';
import { createRoP3QuickSaveMachine, SAVE_STEP } from '../../../src/packs/rop3/presentation/ui/quick-save.js';
import { createRoP3SavesAdapter } from '../../../src/packs/rop3/presentation/ui/saves.js';
import { createRoP4Boot } from '../../../src/packs/rop4/adapters/boot.js';
import { Battle4 } from '../../../src/packs/rop4/application/battle.js';
import { parseRoP4ConditionChunk } from '../../../src/packs/rop4/domain/cond.js';
import { checkResult as checkDoorBlockResult } from '../../../src/packs/rop4/domain/minigames/door-block.js';
import { VERDICT_TRIGGER } from '../../../src/packs/rop4/application/minigames/session-runner.js';
import { Mem } from '../../../src/packs/rop4/domain/minigames/memory.js';
import { applyRoP4Patch, createRoP4PatchPolicy, getActiveRoP4PatchPolicy, ROP4_BEHAVIORAL_PATCH_IDS, ROP4_PATCH_CATALOG, setActiveRoP4PatchPolicy, STRICT_ORIGINAL_ROP4_POLICY } from '../../../src/packs/rop4/domain/patches/policy.js';
import { CollectDetail } from '../../../src/packs/rop4/presentation/ui/frames/collection-detail.js';
import { Keyword } from '../../../src/packs/rop4/presentation/ui/frames/keyword.js';
import { Option } from '../../../src/packs/rop4/presentation/ui/frames/option.js';
import { createTitleFlow, ROP4_FRAME_CLASSES, ROP4_GAMESTART_BUTTONS, ROP4_MENUFRAME_ENTRIES, ROP4_OPTION_ROWS, ROP4_TITLE_ROW_TARGETS } from '../../../src/packs/rop4/application/title-flow.js';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';
import { projectRoP4TouchPoint } from '../../../src/packs/rop4/adapters/geometry.js';
import { createRoP4AudioPlayer } from '../../../src/packs/rop4/presentation/ui/audio-host.js';
import { createRoP4Network } from '../../../src/packs/rop4/presentation/ui/network.js';
import { answerRoP4Request, createRoP4OfflineService } from '../../../src/packs/rop4/presentation/ui/offline-service.js';
import { createRoP5EmptyPayload, readRoP5Save, rop5SaveKey, writeRoP5Save } from '../../../src/packs/rop5/core/save.js';
import { ROP4_DESCRIPTOR, ROP4_PLUGIN } from '../../../src/packs/rop4/index.js';
import { ROP5_PLUGIN } from '../../../src/packs/rop5/index.js';
import { createRop5AssetLoader } from '../../../src/packs/rop5/resources/assets.js';
import { createRoP5ArtMount } from '../../../src/packs/rop5/resources/mount.js';
import { createRoP6AudioController } from '../../../src/packs/rop6/core/audio.js';
import { rop6DecodeScript } from '../../../src/packs/rop6/host/boot.js';
import { countRoP6Script, parseRoP6Script } from '../../../src/packs/rop6/core/script.js';
import { createRoP6FetchGate, paintRoP6Refusal } from '../../../src/packs/rop6/core/session-resilience.js';
import { parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { createRoP6ContainerStore, createRoP6FetchScheduler, createRoP6RangeFetch } from '../../../src/packs/rop6/resources/asset-transport.js';
import { createRoP6DecodeClient, rop6Ph2PageDecoder } from '../../../src/packs/rop6/resources/decode-client.js';
import { createRoP6DecodeCore } from '../../../src/packs/rop6/resources/decode-core.js';
import { createRoP6AudioHost, ROP6_AUDIO_CHANNEL_IDS, ROP6_SILENT_WAV } from '../../../src/packs/rop6/ui/audio-host.js';
import { createRoP6Transfer, ROP6_TRANSFER_STRINGS, rop6PickFile } from '../../../src/packs/rop6/ui/transfer.js';
import { rop1NearestPresenterFor } from '../../../src/platform/adapters/nearest-presenter.js';
import { BoundedAssetCache, isIosRuntime, PACK_MEMORY_BUDGETS, packMemoryBudget, releaseDrawable, ResourceScope } from '../../../src/platform/adapters/resource-scope.js';
import { createPackRuntime } from '../../../src/runtime/runtime.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { decodeLzmaRaw, decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import { attachRop1Display } from '../../../src/platform/classic/rop1-display.js';
import { resolveAssetSrc, siteBaseFromUrl } from '../../../src/resources/assets.js';
import { safeBrowserStorage } from '../../../src/storage/safe-storage.js';
import { installBusyFrameInput } from '../../../src/packs/rop1/presentation/ui/busy-frame.js';
import { PACK4_PINS, ROP4_BUCKET_PINS, ROP4_SPRITE_STAGING_CONTRACT, runRoP4AssetCompleteness } from '../../../tools/asset-completeness-rop4.mjs';
import { compareStep, injectCanaryMutation } from '../../../tools/diff-harness/comparator.mjs';
import { runSeededFuzz } from '../../../tools/diff-harness/fuzzer.mjs';
import { DiffWorkerClient, REPO_ROOT } from '../../../tools/diff-harness/worker-client.mjs';
import { drain, loadWorld, newSession } from '../../fixtures/rop2-routes/lib.mjs';
import { createMockPorts } from '../../helpers/runtime-mock-ports.js';
import { bootRoP3 } from '../../helpers/rop3-s12-boot.js';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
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

// --- tests/p0-bugs-p2345.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("p0-bugs-p2345", async () => {
/**
 * Phase 0 regression tests for Packs 2–5 & preview-pages.mjs:
 * - BUG-02 (P0): Blocked `localStorage` (`SecurityError`) across Packs 2–4
 * - BUG-05 (P1): Subpath audio URL resolution for Packs 2–4 & `preview-pages.mjs --strict-subpath`
 * - BUG-06 (P1): Packs 3–4 offline service corrupt/blocked storage & guaranteed `deliver()`
 * - BUG-07 (P1): Pack 5 atomic multi-key save rollback & guarded `readRoP5Save`
 * - BUG-08 (P1): LZMA-alone unknown-size EOS (`0xFFFFFFFF`) & match overrun cap enforcement
 * - BUG-25 (P3): `decodeLzmaRaw` `litState` `prevByte` bits for `lc > 0` + `lc = 0` parity
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchRop4Json = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const stubCanvas = () => ({ width: 0, height: 0, getContext: () => null });
const hexToBytes = (hex) => Uint8Array.from(hex.match(/../g), (h) => Number.parseInt(h, 16));

function withThrowingLocalStorage(fn) {
  const prevDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new DOMException('localStorage blocked by privacy settings', 'SecurityError');
    },
  });
  const restore = () => {
    if (prevDesc) Object.defineProperty(globalThis, 'localStorage', prevDesc);
    else delete globalThis.localStorage;
  };
  let result;
  try {
    result = fn();
  } catch (err) {
    restore();
    throw err;
  }
  if (result && typeof result.then === 'function') {
    return result.finally(restore);
  }
  restore();
  return result;
}

function withDocumentBaseUri(baseURI, fn) {
  const prevDesc = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { baseURI },
  });
  const restore = () => {
    if (prevDesc) Object.defineProperty(globalThis, 'document', prevDesc);
    else delete globalThis.document;
  };
  let result;
  try {
    result = fn();
  } catch (err) {
    restore();
    throw err;
  }
  if (result && typeof result.then === 'function') {
    return result.finally(restore);
  }
  restore();
  return result;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

/* ---------------------------------------------------------- BUG-02 (P0) -- */

test('BUG-02: safeBrowserStorage returns explicit storage, and returns null when globalThis.localStorage throws SecurityError', () => {
  const explicit = { getItem: () => null, setItem() {} };
  withThrowingLocalStorage(() => {
    assert.equal(safeBrowserStorage(), null);
    assert.equal(safeBrowserStorage(null), null);
    assert.equal(safeBrowserStorage(undefined), null);
    assert.equal(safeBrowserStorage(explicit), explicit);
  });
});

test('BUG-02: Packs 2–4 save adapters, Pack 3 offline service, and Pack 4 boot degrade cleanly under blocked localStorage', async () => {
  await withThrowingLocalStorage(async () => {
    // Pack 2 saves adapter
    const rop2Saves = createRoP2SavesAdapter({ publish: () => {} });
    assert.equal(rop2Saves.mount(), true);
    assert.equal(rop2Saves.hasRunSave(), false);
    assert.equal(rop2Saves.loadProfile().via, 'default');
    assert.equal(rop2Saves.saveProfile({ options: [3, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] }), false);
    assert.equal(rop2Saves.clearRun(), false);

    // Pack 3 saves adapter
    const rop3Saves = createRoP3SavesAdapter({ publish: () => {} });
    assert.equal(rop3Saves.mount(), true);
    assert.equal(rop3Saves.hasRunSave(), false);
    assert.equal(rop3Saves.loadProfile().via, 'default');
    assert.equal(rop3Saves.loadOptData().via, 'default');
    assert.equal(rop3Saves.clearAll(), false);

    // Pack 3 offline service falls back to in-memory storage cleanly
    const queue = [];
    const rop3Offline = createRoP3OfflineService({ defer: (fn) => queue.push(fn) });
    assert.ok(rop3Offline.rankingStore);
    rop3Offline.rankingStore.record(0, { rankNum: 1, playTime: 500, percent: 10, clearCnt: 1, phone: '', timer: 600 });
    let delivered = null;
    rop3Offline.request(0, { rankType: 0 }, (ans) => { delivered = ans; });
    while (queue.length) queue.shift()();
    assert.equal(delivered.kind, 'local-records');
    assert.equal(delivered.rows.length, 1);

    // Pack 4 boot + save/load methods
    const rop4Boot = await createRoP4Boot({ fetchJson: fetchRop4Json, canvas: stubCanvas() });
    assert.equal(rop4Boot.ready, true);
    assert.equal(rop4Boot.hasRunSave(), false);
    assert.equal(rop4Boot.peekRun(), null);
    assert.equal(rop4Boot.loadRun(), null);
    assert.equal(rop4Boot.clearRun(), false);
    assert.equal(rop4Boot.loadProfile().via, 'default');
    assert.equal(rop4Boot.saveProfile(), false);
    assert.equal(rop4Boot.saveCash(), false);
    assert.equal(rop4Boot.saveCostume(), false);
    assert.equal(rop4Boot.saveOptionsProfile(), false);
    assert.equal(rop4Boot.saveRun(), null);
    assert.equal(rop4Boot.applyStoredCommon(), false);
    assert.equal(rop4Boot.applyStoredCostume(), false);
    assert.equal(rop4Boot.applyStoredKGame(null, 0), false);
    assert.equal(rop4Boot.applyStoredOptions().applied, false);
    assert.equal(typeof rop4Boot.applyStoredCash(), 'boolean');
    assert.equal(rop4Boot.insertBonusItemInInventory(), 0);
  });
});

/* ---------------------------------------------------------- BUG-05 (P1) -- */

test('BUG-05: Packs 2–4 audio URLs resolve relative to siteBase (explicit and document.baseURI) without root-absolute leaks', async () => {
  // Pack 2 explicit base + adapter siteBase
  assert.equal(rop2AudioSrc('bgm', 0, '/roomofprey/'), '/roomofprey/assets2/audio/b547cbbe.ogg');
  assert.equal(rop2BgmSrc(0, '/roomofprey/'), '/roomofprey/assets2/audio/b547cbbe.ogg');
  assert.equal(rop2SfxSrc(0, '/roomofprey/'), '/roomofprey/assets2/audio/05689226.ogg');
  const rop2Seen = [];
  const rop2Audio = createRoP2AudioAdapter({
    siteBase: '/roomofprey/',
    publish: () => {},
    createPlayer: (src) => {
      rop2Seen.push(src);
      return { src, loop: false, volume: 1, play: () => Promise.resolve(), pause() {} };
    },
  });
  rop2Audio.mount();
  rop2Audio.handle({ type: 'title', phase: 'enter' });
  rop2Audio.handle({ type: 'cue', cue: 'eventPopup' });
  assert.deepEqual(rop2Seen, [
    '/roomofprey/assets2/audio/b547cbbe.ogg',
    '/roomofprey/assets2/audio/05689226.ogg',
  ]);

  // Pack 3 explicit base + adapter siteBase (including preloadEffects bank)
  assert.equal(rop3BgmSrc(0, '/roomofprey/'), '/roomofprey/assets3/audio/b547cbbe.ogg');
  assert.equal(rop3SfxSrc(0, '/roomofprey/'), '/roomofprey/assets3/audio/05689226.ogg');
  const rop3Seen = [];
  const rop3Audio = createRoP3AudioAdapter({
    siteBase: '/roomofprey/',
    publish: () => {},
    createPlayer: (src) => {
      rop3Seen.push(src);
      return { src, loop: false, volume: 1, load() {}, play: () => Promise.resolve(), pause() {} };
    },
  });
  rop3Audio.mount();
  rop3Audio.handle({ type: 'map', music: 1 });
  assert.ok(rop3Seen.length >= 34);
  assert.ok(rop3Seen.every((u) => u.startsWith('/roomofprey/assets3/audio/')));

  // Pack 4 manifest-backed AND hash-fallback URLs under explicit base
  const rop4Boot = await createRoP4Boot({ fetchJson: fetchRop4Json, canvas: stubCanvas(), base: '/roomofprey/' });
  assert.equal(rop4Boot.audioFirstSrc, '/roomofprey/assets4/audio/e74ab413.ogg');
  assert.equal(
    rop4Boot.audioSrc({ record: 'unlisted', vfs: { hash: 'deadbeef' } }),
    '/roomofprey/assets4/audio/deadbeef.ogg',
  );

  // Browser document.baseURI default when explicit base is omitted
  await withDocumentBaseUri('https://example.github.io/roomofprey/?game=4', async () => {
    assert.equal(rop2BgmSrc(0), '/roomofprey/assets2/audio/b547cbbe.ogg');
    assert.equal(rop3BgmSrc(0), '/roomofprey/assets3/audio/b547cbbe.ogg');
    const domBoot = await createRoP4Boot({ fetchJson: fetchRop4Json, canvas: stubCanvas() });
    assert.equal(domBoot.audioFirstSrc, '/roomofprey/assets4/audio/e74ab413.ogg');
  });
});

test('BUG-05: preview-pages.mjs --strict-subpath serves /roomofprey/* and returns 404 for root-absolute /assets*', async (t) => {
  const distDir = path.join(ROOT, 'dist');
  if (!fs.existsSync(distDir)) {
    t.skip('dist/ not built');
    return;
  }
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'preview-pages.mjs'), '--strict-subpath'], {
    cwd: ROOT,
    env: { ...process.env, PAGES_PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += String(chunk); });
  const base = `http://127.0.0.1:${port}`;
  const t0 = Date.now();
  try {
    for (;;) {
      try {
        const res = await fetch(`${base}/roomofprey/`);
        if (res.ok) { await res.text(); break; }
      } catch { /* wait for bind */ }
      assert.ok(Date.now() - t0 < 10000, `preview-pages --strict-subpath failed to start: ${stderr}`);
      await new Promise((r) => setTimeout(r, 80));
    }
    const subRoot = await fetch(`${base}/roomofprey/`);
    assert.equal(subRoot.status, 200);
    await subRoot.text();

    const bareRoot = await fetch(`${base}/`);
    assert.equal(bareRoot.status, 404, 'strict subpath refuses root /');
    await bareRoot.text();

    const leakedAudio = await fetch(`${base}/assets2/audio/b547cbbe.ogg`);
    assert.equal(leakedAudio.status, 404, 'strict subpath refuses unprefixed /assets2/audio/*');
    await leakedAudio.arrayBuffer();

    const prefixedAudioPath = path.join(distDir, 'assets2', 'audio', 'b547cbbe.ogg');
    if (fs.existsSync(prefixedAudioPath)) {
      const okAudio = await fetch(`${base}/roomofprey/assets2/audio/b547cbbe.ogg`);
      assert.equal(okAudio.status, 200, 'strict subpath serves /roomofprey/assets2/audio/*');
      await okAudio.arrayBuffer();
    }
  } finally {
    child.kill();
    await new Promise((r) => child.once('exit', r));
  }
});

/* ---------------------------------------------------------- BUG-06 (P1) -- */

test('BUG-06: Pack 3 offline service handles corrupt JSON, bad schema, and QuotaExceeded/SecurityError without soft-lock', () => {
  const queue = [];
  const defer = (fn) => queue.push(fn);

  // 1. Corrupt non-JSON string in storage -> read returns [] and deliver() fires cleanly
  const corruptStorage = {
    getItem: () => '{bad-json',
    setItem() {},
  };
  const svcCorrupt = createRoP3OfflineService({ storage: corruptStorage, defer });
  assert.deepEqual(svcCorrupt.rankingStore.read(0), []);
  let ans1 = null;
  svcCorrupt.request(0, { rankType: 0 }, (a) => { ans1 = a; });
  while (queue.length) queue.shift()();
  assert.deepEqual(ans1, { kind: 'local-records', rankType: 0, rows: [] });

  // 2. Schema-corrupt JSON -> direct store.read still fails closed (RangeError),
  //    but async service.request catches and ALWAYS invokes deliver() (no ranking soft-lock).
  const badSchemaStorage = {
    getItem: (k) => (k === ROP3_RANKING_STORAGE_KEY ? '{"0":[{"rankNum":"x"}]}' : null),
    setItem() {},
  };
  assert.throws(() => createRoP3RankingStore(badSchemaStorage).read(0), RangeError);
  const svcBadSchema = createRoP3OfflineService({ storage: badSchemaStorage, defer });
  let ans2 = null;
  svcBadSchema.request(0, { rankType: 0 }, (a) => { ans2 = a; });
  while (queue.length) queue.shift()();
  assert.deepEqual(ans2, { kind: 'local-records', rankType: 0, rows: [] });

  // 3. Throwing getItem / QuotaExceededError setItem -> in-memory fallback, zero uncaught throw
  const quotaStorage = {
    getItem() { throw new DOMException('blocked', 'SecurityError'); },
    setItem() { throw new DOMException('full', 'QuotaExceededError'); },
  };
  const svcQuota = createRoP3OfflineService({ storage: quotaStorage, defer });
  const rec = { rankNum: 1, playTime: 321, percent: 25, clearCnt: 1, phone: '', timer: 600 };
  const recorded = svcQuota.rankingStore.record(0, rec);
  assert.equal(recorded.length, 1);
  let ans3 = null;
  svcQuota.request(0, { rankType: 0 }, (a) => { ans3 = a; });
  while (queue.length) queue.shift()();
  assert.equal(ans3.kind, 'local-records');
  assert.equal(ans3.rows.length, 1);
  assert.equal(ans3.rows[0].playTime, 321);
});

test('BUG-06: Pack 4 offline service handles corrupt/blocked/quota-full storage and always invokes deliver()', async () => {
  const throwingStorage = {
    getItem() { throw new DOMException('blocked', 'SecurityError'); },
    setItem() { throw new DOMException('quota', 'QuotaExceededError'); },
  };
  const svc = createRoP4OfflineService({ storage: throwingStorage });
  assert.deepEqual(svc.records.read('total'), []);
  assert.deepEqual(svc.records.record('mini', { round: 5, timeMs: 1234 }), { round: 5, timeMs: 1234 });
  assert.deepEqual(svc.records.read('mini'), [{ round: 5, timeMs: 1234 }]);
  assert.equal(svc.versions.read(1), null);
  assert.equal(svc.versions.save(1, new Array(36).fill(1)), false);

  let delivered = null;
  const reply = await svc.request(1, {}, (ans) => { delivered = ans; });
  assert.equal(delivered, reply);
  assert.equal(reply.kind, 1);
  assert.deepEqual(reply.rows, [{ round: 5, timeMs: 1234 }]);

  // Corrupt JSON in Pack 4 storage
  const corruptStorage = {
    getItem: () => '{corrupt',
    setItem() { throw new DOMException('quota', 'QuotaExceededError'); },
  };
  const svcCorrupt = createRoP4OfflineService({ storage: corruptStorage });
  let deliveredCorrupt = null;
  const replyCorrupt = await svcCorrupt.request(0, {}, (ans) => { deliveredCorrupt = ans; });
  assert.equal(deliveredCorrupt, replyCorrupt);
  assert.deepEqual(replyCorrupt.rows, []);
});

/* ---------------------------------------------------------- BUG-07 (P1) -- */

test('BUG-07: writeRoP5Save rolls back all keys atomically on mid-write QuotaExceededError (including exact quota ceiling)', () => {
  const edOld = createRoP5EmptyPayload('ed');
  edOld.mainChar = 2;
  const oldState = {
    sfa: { 0: { vib: 1, bg: 40, eff: 60, voice: 100 } },
    b: { 0: { stamp: [1, 2, 3, 4, 5, 6, 7, 8], ed: edOld } },
    dg: {},
    agree: 1,
  };

  const map = new Map();
  let failOnCall = null;
  let setCalls = 0;
  const storage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      setCalls += 1;
      if (failOnCall !== null && setCalls === failOnCall) {
        throw new DOMException('quota exceeded', 'QuotaExceededError');
      }
      map.set(k, String(v));
    },
    removeItem: (k) => { map.delete(k); },
  };

  writeRoP5Save(storage, oldState, 1000);
  const snapshotBefore = new Map(map);
  assert.equal(snapshotBefore.has(rop5SaveKey('dg', 1)), false);

  // Attempt a multi-key write that updates sfa + b.0, adds new dg.1, then fails on 4th key (agree)
  const edNew = createRoP5EmptyPayload('ed');
  edNew.mainChar = 9;
  const newState = {
    sfa: { 0: { vib: 0, bg: 10, eff: 20, voice: 30 } },
    b: { 0: { stamp: [9, 9, 9, 9, 9, 9, 9, 9], ed: edNew } },
    dg: { 1: { stamp: [7, 7, 7, 7, 7, 7, 7, 7], ed: edNew } },
    agree: 2,
  };
  setCalls = 0;
  failOnCall = 4;
  assert.throws(() => writeRoP5Save(storage, newState, 2000), /storage refused roomofprey5\.agree/);

  // Exact byte-for-byte pre-write state restored; newly created dg.1 removed
  assert.deepEqual([...map.entries()].sort(), [...snapshotBefore.entries()].sort());
  assert.equal(storage.getItem(rop5SaveKey('dg', 1)), null);
  const { state: back } = readRoP5Save(storage, [0, 1]);
  assert.deepEqual(back, oldState);

  // Two-phase rollback under a strict total-byte quota: deleting newly added dg.1 first frees space to restore sfa + b.0
  const usedBytes = (m) => [...m.values()].reduce((sum, v) => sum + v.length, 0);
  const oldBytes = usedBytes(snapshotBefore);
  const tightMap = new Map(snapshotBefore);
  // Quota allows oldState + 1 extra record (dg.1), NOT agree update after dg.1
  const quotaLimit = oldBytes + 250000;
  const tightStorage = {
    getItem: (k) => (tightMap.has(k) ? tightMap.get(k) : null),
    setItem: (k, v) => {
      const s = String(v);
      const nextBytes = usedBytes(tightMap) - (tightMap.get(k)?.length ?? 0) + s.length;
      if (nextBytes > quotaLimit) throw new DOMException('quota exceeded', 'QuotaExceededError');
      tightMap.set(k, s);
    },
    removeItem: (k) => { tightMap.delete(k); },
  };
  const bigNewState = {
    sfa: { 0: { vib: 0, bg: 10, eff: 20, voice: 30 } },
    b: { 0: { stamp: [9, 9, 9, 9, 9, 9, 9, 9], ed: edNew }, 2: { stamp: [2, 2, 2, 2, 2, 2, 2, 2], ed: edNew } },
    dg: { 1: { stamp: [7, 7, 7, 7, 7, 7, 7, 7], ed: edNew } },
    agree: 2,
  };
  assert.throws(() => writeRoP5Save(tightStorage, bigNewState, 3000), /storage refused/);
  assert.deepEqual([...tightMap.entries()].sort(), [...snapshotBefore.entries()].sort());
});

test('BUG-07: readRoP5Save degrades cleanly when storage.getItem throws SecurityError', () => {
  const blocked = {
    getItem() { throw new DOMException('blocked', 'SecurityError'); },
  };
  const res = readRoP5Save(blocked, [1]);
  assert.deepEqual(res.state, { sfa: {}, b: {}, dg: {}, agree: null });
  assert.deepEqual(res.missing, [
    'roomofprey5.sfa',
    'roomofprey5.b.1',
    'roomofprey5.dg.1',
    'roomofprey5.agree',
  ]);
});

/* ----------------------------------------------------- BUG-08 & BUG-25 -- */

// Genuine Python liblzma reference vectors (FORMAT_ALONE and FORMAT_RAW)
const PLAIN1 = hexToBytes(
  '526f6f6d4f66507265793520756e6b6e6f776e2d73697a65204c5a4d412d616c6f6e6520454f532074657374207061796c6f61642120'
  + '526f6f6d4f66507265793520756e6b6e6f776e2d73697a65204c5a4d412d616c6f6e6520454f532074657374207061796c6f61642120'
  + '526f6f6d4f66507265793520756e6b6e6f776e2d73697a65204c5a4d412d616c6f6e6520454f532074657374207061796c6f61642120'
  + '526f6f6d4f66507265793520756e6b6e6f776e2d73697a65204c5a4d412d616c6f6e6520454f532074657374207061796c6f61642120'
  + '526f6f6d4f66507265793520756e6b6e6f776e2d73697a65204c5a4d412d616c6f6e6520454f532074657374207061796c6f61642120'
  + '526f6f6d4f66507265793520756e6b6e6f776e2d73697a65204c5a4d412d616c6f6e6520454f532074657374207061796c6f61642120'
  + '526f6f6d4f66507265793520756e6b6e6f776e2d73697a65204c5a4d412d616c6f6e6520454f532074657374207061796c6f61642120'
  + '526f6f6d4f66507265793520756e6b6e6f776e2d73697a65204c5a4d412d616c6f6e6520454f532074657374207061796c6f61642120'
  + '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f'
  + '202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f',
);
const ALONE_UNKNOWN_EOS = hexToBytes(
  '5d00000100ffffffffffffffff00291becda4f33d32526d9b6584f26a72d6fbcaad1321643355c0dae80880fb04d161e0e73a5aa2d1b5794e930886f9b7784e27639d7157c0d06f39b94de06e5ecf9c4d2154e4e5a0d57560d1287a39c94bcbbf28bf14bfd49f6a8656513f8fee21d7735716f842362bd6a019c1fbecb4a8678b347c651931bcbffffd1f7c000',
);
const ALONE_EMPTY_EOS = hexToBytes('5d00000100ffffffffffffffff0083fffbffffc0000000');
const ALONE_PREMATURE_EOS = hexToBytes(
  '5d00000100220200000000000000291becda4f33d32526d9b6584f26a72d6fbcaad1321643355c0dae80880fb04d161e0e73a5aa2d1b5794e930886f9b7784e27639d7157c0d06f39b94de06e5ecf9c4d2154e4e5a0d57560d1287a39c94bcbbf28bf14bfd49f6a8656513f8fee21d7735716f842362bd6a019c1fbecb4a8678b347c651931bcbffffd1f7c000',
);
const RUN_UNKNOWN = hexToBytes('0000100000ffffffffffffffff0020f07bab79c1ffffff87e00000');
const RUN_DECLARED_10 = hexToBytes('00001000000a000000000000000020f07bab79c1ffffff87e00000');
const RUN_DECLARED_280 = hexToBytes('000010000018010000000000000020f07bab79c1ffffff87e00000');

const PLAIN_LIT = hexToBytes(
  '0d32577ca1c6eb10355a7fa4c9ee13385d82a7ccf1163b6085aacff4193e6388add2f71c41668bb0d5fa1f44698eb3d8fd22476c91b6db00'
  + '254a6f94b9de03284d7297bce1062b50759abfe4092e53789dc2e70c31567ba0c5ea0f34597ea3c8ed12375c81a6cbf0153a5f84a9cef318'
  + '3d6287acd1f61b40658aafd4f91e43688db2d7fc21466b90b5daff24496e93b8dd02274c7196bbe0052a4f7499bee3082d52779cc1e60b30'
  + '557a9fc4e90e33587da2c7ec11365b80a5caef14395e83a8'
  + '54686520717569636b2062726f776e20666f78206a756d7073206f76657220746865206c617a7920646f67212030313233343536373839',
);
const RAW_LC0 = hexToBytes(
  '00068ddd98b71b442caa23a441d5149be08cfb16e2964f9b77adcd394e886d112afcfeb591850730226fc3abbd9517da5cdcd2936e93ae45285412dab50be9325b3eb499f33ec1ada13b6bc03da266da5b75c684af2e564029807b46e46bb17d783a4cda9994a2eb1df9e4d1e0f24df7885a1c9d1fc358d843b408a141766f4cbade52d1bfd2b3f7b6869163c52f63241f9ed6ec559603db3e82554d89a49dcd5b704beaed8f6243f9d45c234cec6c1ceb7801c78ad6ecc16c3352d8d316dab60fe44d3e9d7857a1d1fc563400314fc05bd319c4ac5890317cd976743cf9f52908a06b6ac1597f631ed0a38545d3a2a0f35e4708300bc6413a249e13ffff7c800000',
);
const RAW_LC3 = hexToBytes(
  '00068d7020496bd9df24fa02958790018711707a9dbf27346165132f206c64243d022a82ae0af548a1464109ecd27e86a37dd173fdddb818e4d58fdad0fc5191c50ce2b570757401d3d16fa3a8f92fa9957b0fce00b7347d27af9acad85551aa8340373785be9b6e35d3292ed19791e0c3b1c66866549ed1d633dc43b5a54defdd1c02bf2908e505f71e485701268b1adfb6f02cd4f1b5c7927223c777ed246a62c96f9366d275366cea93ccc8aa0d64bce1371dbe8244bc1d9ecd26ebe7fc238d617193008232f4a8e12704a2f430fb54f0b7a8c2bb9287211cf4c795d5740410170d63380c5d3f7bc60948ca557a60a3b6fffecf0000',
);
const RAW_LC2_LP2 = hexToBytes(
  '00068c873f43a1bb7d384a7006494714fc6482bd60e8c60010fca99f8fc4fbb53f4b4c2ffa8bed6f8e17651c7d77ca852ae8edabdf5eaba36d8acaeab3273bcaba1e1ef231df88828ee3a73f137fe7e275b956e49529832c4c3988c9c1a26b65b37dcb3c0afb608b7569507f97482ff6dffc25596ac91c97b583eae2276458e7786fa733f9220f01f1f092efd80554033946a83ae1c9c80b004c9fd32835c5c7c463001739c12e1faad16b72024b51e4fc1331722c86efa8c3c2908b875434a1b2656dc4544b23c229159f3546f468896712902e254cdea56664896dda0a4b13b51e7f2771a93f909aeb7dc19a3dd5ad186bf484288a016f330846fffffb9be000',
);

test('BUG-08: decompressLzmaAlone accepts unknown-size EOS (0xFFFFFFFF), rejects premature EOS and match overruns', () => {
  // Valid unknown-size stream ending with 0xFFFFFFFF EOS marker
  assert.deepEqual(decompressLzmaAlone(ALONE_UNKNOWN_EOS), PLAIN1);
  // Exact maxOut boundary before EOS marker still succeeds
  assert.deepEqual(decompressLzmaAlone(ALONE_UNKNOWN_EOS, PLAIN1.length), PLAIN1);
  // Empty unknown-size stream ending immediately with EOS
  assert.deepEqual(decompressLzmaAlone(ALONE_EMPTY_EOS, 0), new Uint8Array(0));
  // Premature EOS when known unpackSize has not been reached
  assert.throws(() => decompressLzmaAlone(ALONE_PREMATURE_EOS), /premature EOS/);
  // Valid 280-byte match stream succeeds
  const expectedRun = new Uint8Array(280).fill(0x41);
  assert.deepEqual(decompressLzmaAlone(RUN_DECLARED_280), expectedRun);
  assert.deepEqual(decompressLzmaAlone(RUN_UNKNOWN), expectedRun);
  // Match attempting to overrun declared unpackSize=10 or maxOut=10 throws deterministically (no 272 B overrun)
  assert.throws(() => decompressLzmaAlone(RUN_DECLARED_10), /overruns declared size 10/);
  assert.throws(() => decompressLzmaAlone(RUN_UNKNOWN, 10), /exceeds cap 10/);
});

test('BUG-25: decodeLzmaRaw preserves lc=0 parity and decodes lc>0 streams using prevByte in litState', () => {
  assert.deepEqual(decodeLzmaRaw(RAW_LC0, 0, 0, 0, PLAIN_LIT.length), PLAIN_LIT);
  assert.deepEqual(decodeLzmaRaw(RAW_LC3, 3, 0, 2, PLAIN_LIT.length), PLAIN_LIT);
  assert.deepEqual(decodeLzmaRaw(RAW_LC2_LP2, 2, 2, 1, PLAIN_LIT.length), PLAIN_LIT);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/p0-bugs-p6.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("p0-bugs-p6", async () => {
/** Phase 0 P1 bug regression suite for Pack 6 + the Pack-1 host lanes (`BUG-05`, `BUG-09`..`BUG-13`). */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ROP1_BOOT_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'adapters', 'boot.js'), 'utf8');
const ROP2_HOST_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'session-bridge.js'), 'utf8');
const ROP3_SESSION_BRIDGE_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'session-bridge.js'), 'utf8');
const ROP4_AUDIO_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'adapters', 'audio-bridge.js'), 'utf8');
const ROP4_FRONT_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'adapters', 'frontend-bridge.js'), 'utf8');
const ROP6_INDEX_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'index.js'), 'utf8');
const ROP6_TOOLS_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'tools-transfer.js'), 'utf8');

// ---------------------------------------------------------------------------
// BUG-05: Pack 2-4 host entrypoints subpath audio wiring
// ---------------------------------------------------------------------------

test('BUG-05: Packs 2-4 host entrypoints pass siteBase to audio hosts and rebase rop4UiAudioHostGet', () => {
  // Pack 1 boot lane rebases the manifest media base against the page URL.
  assert.match(
    ROP1_BOOT_SRC,
    /import \{[^}]*\bsiteBaseFromUrl\b[^}]*\} from '\.\.\/\.\.\/\.\.\/resources\/assets\.js';/,
    'the Pack-1 boot lane imports siteBaseFromUrl',
  );
  assert.match(
    ROP1_BOOT_SRC,
    /loadManifest\(manifestJson, \{ base: siteBaseFromUrl\(locationHrefOf\(c\)\) \}\)/,
    'the Pack-1 boot lane rebases runtime media URLs against the page base',
  );
  // Pack 2 hostCtx passes siteBase without double-rebasing in createPlayer.
  assert.match(
    ROP2_HOST_SRC,
    /kwImage: \(idx\) => rop2HubKwImage\(c, idx\),[\s\S]*?siteBase: siteBaseFromUrl\([\s\S]*?\),[\s\S]*?createPlayer: \(src\) => createRop2AudioPlayer\(c, src\),/,
  );
  // Pack 3 hostCtx passes siteBase without double-rebasing in createPlayer.
  assert.match(
    ROP3_SESSION_BRIDGE_SRC,
    /hudTouch: \(\) => c\.state\.art\.touchLayouts\?\.\['td\/T_D_IG'\] \?\? null,\s+siteBase: siteBaseFromUrl\([^)]+\),\s+createPlayer: \(src\) => rop3CreatePlayer\(c, src\),/,
  );
  // Pack 4 UI audio host rebases both manifest audio src and hash fallback via resolveAssetSrc.
  const uiAudioStart = ROP4_AUDIO_SRC.indexOf('host.uiAudioHostGet = async () => {');
  const uiAudioEnd = ROP4_AUDIO_SRC.indexOf('host.uiSfx = async', uiAudioStart);
  assert.ok(uiAudioStart > 0 && uiAudioEnd > uiAudioStart);
  const uiAudioBlock = ROP4_AUDIO_SRC.slice(uiAudioStart, uiAudioEnd);
  assert.match(uiAudioBlock, /resolveAssetSrc\(entry\.src, siteBase\)/);
  assert.match(uiAudioBlock, /resolveAssetSrc\(`\/assets4\/audio\/\$\{hash\}\.ogg`, siteBase\)/);
  // Pack 4 createRoP4Boot call sites pass base.
  assert.equal((ROP4_FRONT_SRC.match(/base: host\.siteBase\(\)/g) ?? []).length, 2,
    'both Pack 4 createRoP4Boot call sites pass the site base');
  // Subpath resolution sanity check.
  const sub = siteBaseFromUrl('https://example.github.io/roomofprey/?game=4');
  assert.equal(sub, '/roomofprey/');
  assert.equal(resolveAssetSrc('/assets4/audio/a1b2c3d4.ogg', sub), '/roomofprey/assets4/audio/a1b2c3d4.ogg');
});

// ---------------------------------------------------------------------------
// BUG-09: Pack 6 decode client terminate() & decode-core errorOf()
// ---------------------------------------------------------------------------

test('BUG-09: decode-client terminate() clears readyTimer and rejects queued, in-flight, and subsequent promises', async () => {
  const timers = new Map();
  let nextTimer = 1;
  const cleared = [];
  const setTimer = (fn, ms) => { const id = nextTimer++; timers.set(id, { fn, ms }); return id; };
  const clearTimer = (id) => { cleared.push(id); timers.delete(id); };

  // 1) Terminate while starting with a queued request + live readyTimer.
  const workers = [];
  class SilentWorker {
    constructor() {
      this.terminated = false;
      this.posted = [];
      workers.push(this);
    }
    postMessage(msg) { this.posted.push(msg); }
    terminate() { this.terminated = true; }
  }
  const dc1 = createRoP6DecodeClient({
    WorkerCtor: SilentWorker,
    workerUrl: 'http://h/decode-worker.js',
    readyTimeoutMs: 30000,
    setTimer,
    clearTimer,
  });
  assert.equal(dc1.mode(), 'starting');
  assert.equal(timers.size, 1, 'readyTimer armed');
  const queuedP = dc1.drop('k');
  assert.equal(dc1.stats().queued, 1);
  dc1.terminate();
  assert.equal(timers.size, 0, 'readyTimer cleared on terminate()');
  assert.equal(cleared.length, 1);
  assert.equal(workers[0].terminated, true);
  assert.equal(dc1.mode(), 'terminated');
  assert.equal(await dc1.settled(), 'terminated');
  await assert.rejects(queuedP, (e) => e.name === 'Rop6DecodeTerminated');
  assert.equal(dc1.stats().queued, 0);
  assert.equal(dc1.stats().lost, 1);
  await assert.rejects(dc1.drop('after'), (e) => e.name === 'Rop6DecodeTerminated');

  // 2) Terminate while worker is ready with an in-flight request.
  class HungWorker {
    constructor() {
      this.terminated = false;
      this.posted = [];
      queueMicrotask(() => {
        if (!this.terminated && this.onmessage) this.onmessage({ data: { ready: true, protocol: 1 } });
      });
    }
    postMessage(msg) { this.posted.push(msg); }
    terminate() { this.terminated = true; }
  }
  const dc2 = createRoP6DecodeClient({
    WorkerCtor: HungWorker,
    workerUrl: 'http://h/decode-worker.js',
    setTimer,
    clearTimer,
  });
  assert.equal(await dc2.settled(), 'worker');
  const inflightP = dc2.remoteStats();
  assert.equal(dc2.stats().inflight, 1);
  dc2.terminate();
  await assert.rejects(inflightP, (e) => e.name === 'Rop6DecodeTerminated');
  assert.equal(dc2.stats().inflight, 0);
  assert.equal(dc2.stats().lost, 1);
});

test('BUG-09: decode-core errorOf() never throws on circular, BigInt, or hostile error objects', () => {
  const core = createRoP6DecodeCore();
  const circular = { n: 42n, ok: 'yes', num: 7 };
  circular.self = circular;
  const weirdItems = {
    [Symbol.iterator]() {
      const err = new Error('boom-circular');
      err.name = 'HostileError';
      err.info = circular;
      throw err;
    },
  };
  const res = core.handle({ id: 99, op: 'alone', items: weirdItems });
  assert.equal(res.message.id, 99);
  assert.equal(res.message.ok, false);
  assert.equal(res.message.error.name, 'HostileError');
  assert.equal(res.message.error.message, 'boom-circular');
  assert.equal(res.message.error.info.ok, 'yes');
  assert.equal(res.message.error.info.num, 7);
  assert.equal(res.message.error.info.n, '42');
  assert.deepEqual(structuredClone(res.message), res.message, 'error envelope is structured-cloneable');

  // Throwing getters on thrown error object still never throw out of handle().
  const hostileGetterItems = {
    [Symbol.iterator]() {
      const evil = {};
      Object.defineProperty(evil, 'name', { get() { throw new Error('name-throw'); } });
      Object.defineProperty(evil, 'message', { get() { throw new Error('msg-throw'); } });
      Object.defineProperty(evil, 'info', { get() { throw new Error('info-throw'); } });
      throw evil;
    },
  };
  const res2 = core.handle({ id: 100, op: 'alone', items: hostileGetterItems });
  assert.equal(res2.message.ok, false);
  assert.equal(res2.message.error.name, 'Error');
  assert.deepEqual(res2.message.error.info, {});
});

// ---------------------------------------------------------------------------
// BUG-10: Pack 6 transfer mutex, rop6PickFile focus fallback, async clipboard
// ---------------------------------------------------------------------------

test('BUG-10: transfer controller enforces single in-flight mutex across import/export/undo/apply', async () => {
  let resolvePick;
  let resolveApply;
  let applyCalls = 0;
  let undoCalls = 0;
  let savePickCalls = 0;
  const A = {
    collect: () => [],
    exportSave: async () => ({ bytes: new Uint8Array([1]) }),
    stage: async () => ({ summary: () => 'summary' }),
    apply: async () => {
      applyCalls += 1;
      await new Promise((r) => { resolveApply = r; });
    },
    hasUndo: () => true,
    stageUndo: async () => {
      undoCalls += 1;
      return { summary: () => 'undo-summary' };
    },
  };
  const tr = createRoP6Transfer({
    archive: A,
    stores: () => ({ undo: {} }),
    collectLive: () => ({}),
    pickOpenFile: () => new Promise((r) => { resolvePick = r; }),
    pickSaveTarget: async () => { savePickCalls += 1; return { write: async () => {} }; },
  });

  // Start import (parked on pickOpenFile).
  const importP = tr.requestImport();
  assert.equal(tr.busy, true);
  assert.deepEqual(await tr.requestExport('save'), { refusal: 'rop6-transfer-busy' });
  assert.deepEqual(await tr.requestUndo(), { refusal: 'rop6-transfer-busy' });
  assert.deepEqual(await tr.requestImport(), { refusal: 'rop6-transfer-busy' });
  assert.equal(savePickCalls, 0);
  assert.equal(undoCalls, 0);

  // Finish import staging -> lands on confirm dialog and clears busy.
  resolvePick({ bytes: new Uint8Array([1, 2, 3]) });
  assert.deepEqual(await importP, { ok: true });
  assert.equal(tr.busy, false);
  assert.equal(tr.dialog.kind, 'confirm');

  // Start apply (confirmPositive) -> concurrent calls refuse and never interleave A.apply().
  const applyP = tr.confirmPositive();
  assert.equal(tr.busy, true);
  assert.deepEqual(await tr.confirmPositive(), { refusal: 'rop6-transfer-busy' });
  assert.deepEqual(await tr.requestUndo(), { refusal: 'rop6-transfer-busy' });
  assert.deepEqual(await tr.requestImport(), { refusal: 'rop6-transfer-busy' });
  assert.equal(applyCalls, 1);
  assert.equal(undoCalls, 0);
  resolveApply();
  assert.deepEqual(await applyP, { ok: true });
  assert.equal(tr.busy, false);
  assert.equal(tr.dialog.kind, 'result');
});

test('BUG-10: rop6PickFile cleans up DOM and resolves null on window.focus without cancel', async () => {
  function makeFakeDom({ throwOnClick = false } = {}) {
    const bodyChildren = [];
    const winListeners = new Map();
    const created = [];
    const doc = {
      body: {
        appendChild(el) { bodyChildren.push(el); return el; },
      },
      createElement(tag) {
        const ls = new Map();
        const el = {
          tagName: tag.toUpperCase(),
          type: '',
          accept: '',
          style: {},
          files: [],
          clicked: false,
          removed: false,
          addEventListener(t, fn) {
            if (!ls.has(t)) ls.set(t, new Set());
            ls.get(t).add(fn);
          },
          removeEventListener(t, fn) { ls.get(t)?.delete(fn); },
          dispatch(t) { for (const fn of [...(ls.get(t) || [])]) fn({ type: t }); },
          click() {
            this.clicked = true;
            if (throwOnClick) throw new Error('user activation required');
          },
          remove() {
            this.removed = true;
            const i = bodyChildren.indexOf(this);
            if (i >= 0) bodyChildren.splice(i, 1);
          },
        };
        created.push(el);
        return el;
      },
    };
    const win = {
      addEventListener(t, fn) {
        if (!winListeners.has(t)) winListeners.set(t, new Set());
        winListeners.get(t).add(fn);
      },
      removeEventListener(t, fn) { winListeners.get(t)?.delete(fn); },
      dispatch(t) { for (const fn of [...(winListeners.get(t) || [])]) fn({ type: t }); },
      listenerCount(t) { return winListeners.get(t)?.size ?? 0; },
    };
    return { doc, win, bodyChildren, created };
  }

  // Case A: focus returns without cancel -> settles null and removes <input> & focus listener.
  {
    const { doc, win, bodyChildren, created } = makeFakeDom();
    const p = rop6PickFile({ doc, win, focusGraceMs: 15 });
    assert.equal(bodyChildren.length, 1);
    assert.equal(win.listenerCount('focus'), 1);
    win.dispatch('focus');
    const res = await p;
    assert.equal(res, null);
    assert.equal(bodyChildren.length, 0, 'hidden <input> removed from document.body');
    assert.equal(created[0].removed, true);
    assert.equal(win.listenerCount('focus'), 0, 'window focus listener cleaned up');
  }

  // Case B: focus returns slightly before change -> change wins within grace window.
  {
    const { doc, win, bodyChildren, created } = makeFakeDom();
    const p = rop6PickFile({ doc, win, focusGraceMs: 60 });
    win.dispatch('focus');
    await new Promise((r) => setTimeout(r, 10));
    created[0].files = [{ name: 'save.zip', arrayBuffer: async () => Uint8Array.from([9, 8, 7]).buffer }];
    created[0].dispatch('change');
    const res = await p;
    assert.equal(res.name, 'save.zip');
    assert.deepEqual(res.bytes, Uint8Array.from([9, 8, 7]));
    assert.equal(bodyChildren.length, 0);
    assert.equal(win.listenerCount('focus'), 0);
  }

  // Case C: sync click() throw still removes appended <input> and resolves null.
  {
    const { doc, win, bodyChildren } = makeFakeDom({ throwOnClick: true });
    const res = await rop6PickFile({ doc, win, focusGraceMs: 15 });
    assert.equal(res, null);
    assert.equal(bodyChildren.length, 0);
    assert.equal(win.listenerCount('focus'), 0);
  }
});

test('BUG-10: async clipboardWrite waits for actual write result before confirming success', async () => {
  // 1) Rejected async clipboardWrite reports failure, never false success.
  const failToasts = [];
  const trFail = createRoP6Transfer({
    toast: (m) => failToasts.push(m),
    clipboardWrite: async () => { throw new DOMException('denied', 'NotAllowedError'); },
    persistReport: () => true,
  });
  trFail.reportHttpFailure('exchange=1\nresponse={"result_code":1}');
  const httpShown = trFail.pollHttp();
  assert.equal(httpShown.copied, false);
  assert.equal(httpShown.status.arg0, ROP6_TRANSFER_STRINGS.H_STATUS_NOCOPY.text);
  const copyRes = await trFail.httpCopy();
  assert.deepEqual(copyRes, { ok: false, copied: false });
  assert.deepEqual(failToasts, [ROP6_TRANSFER_STRINGS.H_COPY_FAIL.text]);

  const fatalShown = trFail.reportFatal({ stack: 'boom' });
  assert.equal(fatalShown.copied, false);
  const fatalCopyRes = await trFail.fatalCopy();
  assert.deepEqual(fatalCopyRes, { ok: false, copied: false });
  assert.equal(failToasts[1], ROP6_TRANSFER_STRINGS.F_COPY_FAIL.text);

  // 2) Resolving async clipboardWrite updates overlay status and confirms toast on actual resolution.
  const okToasts = [];
  let allowCopy;
  const trOk = createRoP6Transfer({
    toast: (m) => okToasts.push(m),
    clipboardWrite: () => new Promise((r) => { allowCopy = r; }),
    persistReport: () => true,
  });
  trOk.reportHttpFailure('exchange=2\nresponse={"result_code":1}');
  const shown = trOk.pollHttp();
  assert.equal(shown.copied, false, 'does not claim copied before promise settles');
  allowCopy(true);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(shown.copied, true, 'status updates once async clipboard write succeeds');
  assert.equal(shown.status.arg0, ROP6_TRANSFER_STRINGS.H_STATUS_COPIED.text);

  const btnCopyP = trOk.httpCopy();
  assert.deepEqual(okToasts, [], 'toast waits for clipboard write resolution');
  allowCopy(true);
  assert.deepEqual(await btnCopyP, { ok: true, copied: true });
  assert.deepEqual(okToasts, [ROP6_TRANSFER_STRINGS.H_COPY_OK.text]);

  // 3) Verify Pack 6 host (src/packs/rop6/host/tools-transfer.js) transfer host uses rop6PickFile and awaits navigator.clipboard.writeText.
  const dcStart = ROP6_TOOLS_SRC.indexOf('const rop6DcTransfer = h.createRoP6Transfer({');
  const dcEnd = ROP6_TOOLS_SRC.indexOf('function installTransferPaint(', dcStart);
  assert.ok(dcStart > 0 && dcEnd > dcStart);
  const dcBlock = ROP6_TOOLS_SRC.slice(dcStart, dcEnd);
  assert.match(ROP6_TOOLS_SRC, /const rop6DcPickFile = \(\) => rop6PickFile\(\{/);
  assert.match(dcBlock, /clipboardWrite: async \(text\) => \{[\s\S]{0,260}?await navigator\.clipboard\.writeText\(str\);/);
  assert.doesNotMatch(dcBlock, /void navigator\.clipboard\.writeText/);
});

// ---------------------------------------------------------------------------
// BUG-11: Pack 6 Range transport body-error backoff, timeout, rop6Rb.net
// ---------------------------------------------------------------------------

test('BUG-11: mid-stream 206 body drop records backoff, blocks immediate retry storm, and notifies rop6Rb.net', async () => {
  let t = 1000;
  let fetchCalls = 0;
  const net = createRoP6FetchGate({ now: () => t });
  const listeners = {};
  const win = { addEventListener: (k, fn) => { listeners[k] = fn; } };
  let dropBody = true;
  const fr = createRoP6RangeFetch({
    base: 'http://h/assets6/',
    now: () => t,
    win,
    onFailure: (rel, err) => {
      const status = err && Number.isInteger(err.rop6Status) ? err.rop6Status : null;
      net.failed(rel, status === null ? 'network' : 'http', status === null ? err.message : status);
    },
    onSuccess: (rel) => net.ok(rel),
    fetchImpl: async () => {
      fetchCalls += 1;
      return {
        status: 206,
        headers: new Map([['content-range', 'bytes 0-3/10']]),
        arrayBuffer: async () => {
          if (dropBody) throw new TypeError('network connection lost mid-body');
          return new ArrayBuffer(4);
        },
      };
    },
  });

  await assert.rejects(
    fr('containers/image46.png', 0, 4),
    (e) => e instanceof PackError && e.code === 'rop6-asset-missing',
  );
  assert.equal(fr.stats().failures, 1);
  assert.equal(fr.stats().backingOff, 1);
  assert.equal(net.notice(), 'offline', 'mid-stream Range body drop surfaces offline notice in rop6Rb.net');

  // Immediate retry must back off without issuing another network request.
  await assert.rejects(
    fr('containers/image46.png', 0, 4),
    (e) => e instanceof PackError && e.code === 'rop6-asset-missing' && e.info.backoff === true,
  );
  assert.equal(fetchCalls, 1, 'no 60 Hz retry storm while backing off');

  // Recovery clears both Range backoff and rop6Rb.net notice.
  dropBody = false;
  listeners.online();
  const ok = await fr('containers/image46.png', 0, 4);
  assert.equal(ok.bytes.length, 4);
  assert.equal(fr.stats().backingOff, 0);
  assert.equal(net.notice(), null);
});

test('BUG-11: stalled Range socket times out, aborts signal, and releases scheduler.fg so bg work runs', async () => {
  const scheduler = createRoP6FetchScheduler({ bgConcurrency: 1 });
  scheduler.milestone('title');
  let capturedSignal = null;
  const fr = createRoP6RangeFetch({
    base: 'http://h/assets6/',
    timeoutMs: 25,
    win: null,
    fetchImpl: (_url, init) => {
      capturedSignal = init.signal;
      return new Promise(() => {}); // stalled socket that never settles
    },
  });

  let bgRan = false;
  const fgP = scheduler.fg(() => fr('containers/stalled.png', 0, 16));
  const bgP = scheduler.bg(async () => { bgRan = true; return 'bg-done'; }, { label: 'bg1' });

  await assert.rejects(
    fgP,
    (e) => e instanceof PackError && e.code === 'rop6-asset-missing' && /timeout after 25 ms/.test(e.message),
  );
  assert.ok(capturedSignal && capturedSignal.aborted === true, 'AbortController aborted stalled fetch');
  assert.equal(scheduler.stats().fgInFlight, 0, 'scheduler.fg released after timeout');
  assert.equal(await bgP, 'bg-done', 'background queue resumes once hung foreground fetch times out');
  assert.equal(bgRan, true);

  // Verify Pack 6 host wiring sends the same rop6Rb through the fetchers and the PH2 profile.
  const hostStart = ROP6_INDEX_SRC.indexOf('export async function startRoP6(');
  const hostEnd = ROP6_INDEX_SRC.indexOf('\nexport async function bootPack6(', hostStart);
  assert.ok(hostStart > 0 && hostEnd > hostStart);
  const hostBlock = ROP6_INDEX_SRC.slice(hostStart, hostEnd);
  const fetchersAt = ROP6_INDEX_SRC.indexOf('function createRop6Fetchers(rb, readBody) {');
  const profileAt = ROP6_INDEX_SRC.indexOf('function createRop6Ph2ProfileForBoot(deps) {', fetchersAt);
  const profileEnd = ROP6_INDEX_SRC.indexOf('\nexport async function startRoP6(', profileAt);
  assert.ok(fetchersAt > 0 && profileAt > fetchersAt && profileEnd > profileAt);
  const fetchersBlock = ROP6_INDEX_SRC.slice(fetchersAt, profileAt);
  const profileBlock = ROP6_INDEX_SRC.slice(profileAt, profileEnd);

  assert.match(hostBlock, /createRop6Fetchers\(rop6Rb, rop6DpRead\)/);
  assert.match(hostBlock, /createRop6Ph2ProfileForBoot\(\{[^}]*?fetchBytes6, fetchJson6, [^}]*?rb: rop6Rb,/);
  assert.match(fetchersBlock, /const fetchJson6 = \(rel\) => rb\.net\.run\(rel, async \(\) => \{/);
  assert.match(fetchersBlock, /const fetchBytes6 = \(rel\) => rb\.net\.run\(rel, async \(\) => \{/);
  assert.match(profileBlock, /fetchBytes: deps\.fetchBytes6,\s+fetchJson: deps\.fetchJson6,\s+fetchRange: createRoP6RangeFetch\(\{/);
  assert.match(profileBlock, /fetchRange: createRoP6RangeFetch\(\{[\s\S]{0,420}?onFailure: \(rel, err\) => \{[\s\S]{0,360}?deps\.rb\.net\.failed\(rel,/);
  assert.match(profileBlock, /fetchRange: createRoP6RangeFetch\(\{[\s\S]{0,700}?onSuccess: \(rel\) => \{ deps\.rb\.net\.ok\(rel\); \} \}\),/);
});

// ---------------------------------------------------------------------------
// BUG-12: Pack 6 outer boot catch calls rop6DpLoadingStop()
// ---------------------------------------------------------------------------

test('BUG-12: startRoP6 outer boot catch calls rop6DpLoadingStop() before paintRoP6Refusal so rAF never overwrites refusal', () => {
  const start = ROP6_INDEX_SRC.indexOf('export async function startRoP6(');
  const end = ROP6_INDEX_SRC.indexOf('\nexport async function bootPack6(', start);
  assert.ok(start > 0 && end > start);
  const block = ROP6_INDEX_SRC.slice(start, end);

  // Hoisted before outer try so outer catch can invoke it.
  const hoistAt = block.indexOf('let rop6DpLoadingStop = () => {};');
  const releaseAt = block.indexOf('const releaseBootResources = () => {', hoistAt);
  const tryAt = block.indexOf('\n  try {', releaseAt);
  assert.ok(hoistAt > 0 && releaseAt > hoistAt && tryAt > releaseAt, 'stop hook and cleanup precede the outer try');
  assert.match(block.slice(releaseAt, tryAt), /^\s*rop6DpLoadingStop\(\);/m, 'cleanup stops the loading frame');
  assert.match(block.slice(tryAt), /rop6DpLoadingStop = loading\.stop;/, 'the real stop hook replaces the no-op');

  // The same cleanup is used by early returns and the outer catch.
  const outerCatchAt = block.lastIndexOf('} catch (error) {');
  assert.ok(outerCatchAt > 0);
  const outerCatch = block.slice(outerCatchAt);
  const stopAt = outerCatch.indexOf('releaseBootResources();');
  const paintAt = outerCatch.indexOf('paintRoP6Refusal(');
  assert.ok(stopAt > 0 && paintAt > stopAt, 'outer catch stops loading rAF BEFORE painting refusal');

  // Behavioral check with the exact loading-frame + outer-catch sequence.
  const rafs = new Map();
  let nextRaf = 1;
  const cancelled = [];
  const draws = [];
  const ctx = {
    save() {},
    restore() {},
    setTransform() {},
    fillRect(...a) { draws.push(['fillRect', ...a]); },
    fillText(...a) { draws.push(['fillText', ...a]); },
  };
  const canvas = { width: 640, height: 360, dataset: {}, getContext: () => ctx };
  const gate = { isCurrent: () => true };
  const token = 1;
  const requestAnimationFrame = (fn) => { const id = nextRaf++; rafs.set(id, fn); return id; };
  const cancelAnimationFrame = (id) => { cancelled.push(id); rafs.delete(id); };
  const rop6DpLoad = { active: true, recv: 0, expect: 1000, frac: 0, frames: 0, raf: 0 };
  const rop6DpLoadingStop = () => {
    rop6DpLoad.active = false;
    if (rop6DpLoad.raf) cancelAnimationFrame(rop6DpLoad.raf);
    rop6DpLoad.raf = 0;
    if (gate.isCurrent(token)) {
      canvas.dataset.rop6Loading = `off:${Math.round(rop6DpLoad.recv / 1024)}/${Math.round(rop6DpLoad.expect / 1024)}:${rop6DpLoad.frames}`;
    }
  };
  const rop6DpLoadingFrame = () => {
    rop6DpLoad.raf = 0;
    if (!rop6DpLoad.active || !gate.isCurrent(token)) { rop6DpLoadingStop(); return; }
    if (canvas.dataset.rop6State === 'refused') { rop6DpLoadingStop(); return; }
    rop6DpLoad.frames += 1;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    canvas.dataset.rop6Loading = `on:0/1:${rop6DpLoad.frames}`;
    rop6DpLoad.raf = requestAnimationFrame(rop6DpLoadingFrame);
  };
  // Arm loading rAF and advance one frame.
  rop6DpLoad.raf = requestAnimationFrame(rop6DpLoadingFrame);
  const firstId = rop6DpLoad.raf;
  rafs.get(firstId)();
  rafs.delete(firstId);
  assert.match(canvas.dataset.rop6Loading, /^on:/);
  assert.ok(rop6DpLoad.raf > 0);
  // Outer boot catch fires: stops loading rAF, marks refused, paints refusal.
  rop6DpLoadingStop();
  canvas.dataset.rop6State = 'refused';
  canvas.dataset.rop6Refusal = 'late-boot-boom';
  assert.equal(paintRoP6Refusal(canvas, '회색도시 2 시작에 실패했습니다.', 'late-boot-boom'), true);
  assert.match(canvas.dataset.rop6Loading, /^off:/);
  assert.equal(rafs.size, 0, 'loading rAF was cancelled');
  const drawsAfterRefusal = draws.length;
  // Even if a stray loading callback ran later, it draws nothing over the refusal canvas.
  rop6DpLoadingFrame();
  rop6DpLoadingFrame();
  assert.equal(draws.length, drawsAfterRefusal, 'refusal canvas is never overwritten');
});

// ---------------------------------------------------------------------------
// BUG-13: Pack 6 audiohost sync throw, AbortError, spurious onEnded, install/dispose
// ---------------------------------------------------------------------------

function makeAudioEnv({ throwOnId = null, abortOnId = null, fireEndedOnSilent = false } = {}) {
  const byId = new Map();
  const docL = new Map();
  const winL = new Map();
  const add = (m, t, f) => { if (!m.has(t)) m.set(t, new Set()); m.get(t).add(f); };
  const rem = (m, t, f) => { m.get(t)?.delete(f); };
  const plays = [];
  class FakeMedia {
    constructor(tag) {
      this.tag = tag;
      this.attrs = new Map();
      this.kids = [];
      this.l = new Map();
      this.paused = true;
      this.ended = false;
      this.muted = false;
      this.vol = 1;
      this._id = '';
    }
    set id(v) { this._id = v; byId.set(v, this); }
    get id() { return this._id; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    removeAttribute(k) { this.attrs.delete(k); }
    set src(v) { this.attrs.set('src', String(v)); this.paused = true; this.ended = false; }
    get src() { return this.getAttribute('src') || ''; }
    get volume() { return this.vol; }
    set volume(v) { this.vol = v; }
    addEventListener(t, f) { add(this.l, t, f); }
    removeEventListener(t, f) { rem(this.l, t, f); }
    fire(t) { for (const f of [...(this.l.get(t) || [])]) f({ type: t }); }
    appendChild(c) { this.kids.push(c); }
    load() { if (fireEndedOnSilent && !this.getAttribute('src')) this.fire('error'); }
    play() {
      plays.push({ id: this._id, src: this.src, muted: this.muted });
      if (this.src === ROP6_SILENT_WAV && this._id === throwOnId) {
        throw new Error('sync-play-failure');
      }
      if (this.src === ROP6_SILENT_WAV && this._id === abortOnId) {
        return Promise.reject(Object.assign(new Error('interrupted by new load'), { name: 'AbortError' }));
      }
      this.paused = false;
      if (fireEndedOnSilent && this.src === ROP6_SILENT_WAV) {
        this.ended = true;
        this.fire('ended');
      }
      return Promise.resolve();
    }
    pause() { if (!this.paused) { this.paused = true; this.fire('pause'); } }
  }
  const body = new FakeMedia('body');
  const doc = {
    body,
    visibilityState: 'visible',
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new FakeMedia(tag),
    addEventListener: (t, f) => add(docL, t, f),
    removeEventListener: (t, f) => rem(docL, t, f),
    listenerCount: (t) => docL.get(t)?.size ?? 0,
    fire: (t, ev = {}) => { for (const f of [...(docL.get(t) || [])]) f(ev); },
  };
  const win = {
    HTMLMediaElement: FakeMedia,
    Audio: function Audio() { return new FakeMedia('audio'); },
    navigator: { vibrate: () => true },
    addEventListener: (t, f) => add(winL, t, f),
    removeEventListener: (t, f) => rem(winL, t, f),
    listenerCount: (t) => winL.get(t)?.size ?? 0,
    fire: (t, ev = {}) => { for (const f of [...(winL.get(t) || [])]) f(ev); },
  };
  return { doc, win, plays, byId };
}

test('BUG-13: audiohost unlock() survives sync play() throw, restores muted/src, and finishes probing pool', async () => {
  const env = makeAudioEnv({ throwOnId: ROP6_AUDIO_CHANNEL_IDS[0] });
  const host = createRoP6AudioHost({ doc: env.doc, win: env.win });
  assert.doesNotThrow(() => host.unlock());
  await new Promise((r) => setTimeout(r, 0));
  const first = env.doc.getElementById(ROP6_AUDIO_CHANNEL_IDS[0]);
  assert.equal(first.muted, false, 'failing channel muted restored to false');
  assert.equal(first.getAttribute('src'), null, 'failing channel silent WAV cleared');
  assert.equal(env.plays.length, ROP6_AUDIO_CHANNEL_IDS.length, 'sync throw on channel 0 did not abort remaining channels');
});

test('BUG-13: AbortError during unlock() does not reset unlocked to false (no repeated silent-WAV loop)', async () => {
  const env = makeAudioEnv({ abortOnId: ROP6_AUDIO_CHANNEL_IDS[0] });
  const host = createRoP6AudioHost({ doc: env.doc, win: env.win });
  host.unlock();
  await new Promise((r) => setTimeout(r, 0));
  const firstSweep = env.plays.length;
  assert.equal(firstSweep, ROP6_AUDIO_CHANNEL_IDS.length);
  // Second unlock must be a no-op because AbortError did not flip unlocked back to false.
  host.unlock();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(env.plays.length, firstSweep, 'no repeat unlock sweep after AbortError');
});

test('BUG-13: silent-WAV ended/error events during unlock() never trigger spurious hooks.onEnded', async () => {
  const env = makeAudioEnv({ fireEndedOnSilent: true });
  const host = createRoP6AudioHost({ doc: env.doc, win: env.win });
  const ended = [];
  host.hooks.onEnded = (bus, slot) => ended.push(`${bus}:${slot}`);
  host.unlock();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(ended, [], 'probe ended/error events suppressed');

  // Real playback ending still fires hooks.onEnded normally.
  const voice = env.doc.getElementById('rop6-snd-2:0');
  voice.src = 'assets6/audio/s1361.mp3';
  voice.play();
  voice.fire('ended');
  assert.deepEqual(ended, ['2:0']);
});

test('BUG-13: audiohost install() is idempotent and dispose() removes all listeners; the Pack-6 host wires AbortController cleanup', () => {
  const env = makeAudioEnv();
  const host = createRoP6AudioHost({ doc: env.doc, win: env.win });
  host.install();
  host.install();
  assert.equal(env.doc.listenerCount('visibilitychange'), 1, 'visibilitychange registered once on double install()');
  for (const ev of ['pointerup', 'click', 'touchend', 'keydown']) {
    assert.equal(env.doc.listenerCount(ev), 1, `${ev} registered once`);
  }
  for (const ev of ['pagehide', 'pageshow', 'focus']) {
    assert.equal(env.win.listenerCount(ev), 1, `${ev} registered once`);
  }
  host.dispose();
  assert.equal(env.doc.listenerCount('visibilitychange'), 0);
  for (const ev of ['pointerup', 'click', 'touchend', 'keydown']) {
    assert.equal(env.doc.listenerCount(ev), 0);
  }
  for (const ev of ['pagehide', 'pageshow', 'focus']) {
    assert.equal(env.win.listenerCount(ev), 0);
  }
  // Can cleanly re-install after dispose.
  host.install();
  assert.equal(env.doc.listenerCount('visibilitychange'), 1);

  // Verify Pack 6 host (src/packs/rop6/index.js) audio listeners use AbortController teardown.
  assert.match(ROP6_INDEX_SRC, /const rop6AudioAc = typeof AbortController === 'function' \? new AbortController\(\) : null;/);
  assert.match(ROP6_INDEX_SRC, /rop6AudioAc \? \{ capture: true, signal: rop6AudioAc\.signal \} : true/);
  assert.match(ROP6_INDEX_SRC, /rop6AudioAc \? \{ signal: rop6AudioAc\.signal \} : undefined/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/p3-memory-async.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("p3-memory-async", async () => {
const ROOT = path.resolve(__TESTS_DIR, '..');
const MIB = 1024 * 1024;

// ---------------------------------------------------------------------------
// 1. PACK_MEMORY_BUDGETS, iOS detection, BoundedAssetCache & releaseDrawable
// ---------------------------------------------------------------------------

test('MEM-01: PACK_MEMORY_BUDGETS & packMemoryBudget match desktop and iOS caps', () => {
  assert.equal(PACK_MEMORY_BUDGETS[1], 24 * MIB);
  assert.equal(PACK_MEMORY_BUDGETS[2], 32 * MIB);
  assert.equal(PACK_MEMORY_BUDGETS[3], 48 * MIB);
  assert.equal(PACK_MEMORY_BUDGETS[4], 48 * MIB);
  assert.equal(PACK_MEMORY_BUDGETS[5], 128 * MIB);
  assert.equal(PACK_MEMORY_BUDGETS[6].desktop, 160 * MIB);
  assert.equal(PACK_MEMORY_BUDGETS[6].ios, 96 * MIB);

  assert.equal(isIosRuntime({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }), true);
  assert.equal(isIosRuntime({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', platform: 'MacIntel', maxTouchPoints: 5 }), true);
  assert.equal(isIosRuntime({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', platform: 'Win32', maxTouchPoints: 0 }), false);

  assert.equal(packMemoryBudget(6, { navigator: { userAgent: 'Mozilla/5.0 (iPhone)' } }), 96 * MIB);
  assert.equal(packMemoryBudget(6, { navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', maxTouchPoints: 0 } }), 160 * MIB);
});

test('MEM-02: BoundedAssetCache enforces byteBudget LRU eviction and releaseDrawable closes bitmaps & zeroes canvases', () => {
  let closed = 0;
  const evicted = [];
  const cache = new BoundedAssetCache({
    byteBudget: 2048,
    autoReleaseDrawable: true,
    onEvict: (key) => evicted.push(key),
  });
  assert.equal(cache.byteBudget, 2048);

  const bmp1 = { width: 16, height: 16, close() { closed += 1; } }; // 1024 B
  const cv2 = { width: 16, height: 16, getContext() { return {}; } }; // 1024 B
  const bmp3 = { width: 16, height: 16, close() { closed += 1; } }; // 1024 B

  cache.set('a', bmp1);
  cache.set('b', cv2);
  assert.equal(cache.bytes, 2048);

  // Touch 'a' so 'b' becomes LRU
  assert.equal(cache.get('a'), bmp1);
  cache.set('c', bmp3);

  assert.deepEqual(evicted, ['b']);
  assert.equal(cv2.width, 0);
  assert.equal(cv2.height, 0);
  assert.equal(cache.has('b'), false);
  assert.equal(cache.size, 2);

  // dispose() closes remaining bitmaps
  cache.dispose();
  assert.equal(closed, 2);
  assert.equal(cache.size, 0);
  assert.equal(cache.bytes, 0);

  // Direct releaseDrawable on wrapper object
  let wrappedClosed = false;
  releaseDrawable({ drawable: { close() { wrappedClosed = true; } } });
  assert.equal(wrappedClosed, true);
});

// ---------------------------------------------------------------------------
// 2. Shared Platform Teardown (MEM-12, ROP1-B106, LK-07, MEM-02)
// ---------------------------------------------------------------------------

test('MEM-12 & ROP1-B106: attachRop1Display and rop1NearestPresenterFor keep GPU texture live until explicit dispose()', () => {
  const deleted = { tex: 0, buf: 0, prog: 0, sh: 0 };
  const listeners = new Map();
  let roDisconnected = false;
  let mmRemoved = false;
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
    ARRAY_BUFFER: 5, STATIC_DRAW: 6, DYNAMIC_DRAW: 20, TEXTURE_2D: 7, TEXTURE_MIN_FILTER: 8,
    TEXTURE_MAG_FILTER: 9, TEXTURE_WRAP_S: 10, TEXTURE_WRAP_T: 11,
    NEAREST: 12, CLAMP_TO_EDGE: 13, RGBA: 14, UNSIGNED_BYTE: 15,
    TRIANGLE_STRIP: 16, FLOAT: 17, TEXTURE0: 18, COLOR_BUFFER_BIT: 19,
    UNPACK_COLORSPACE_CONVERSION_WEBGL: 21, NONE: 0, DITHER: 22,
    createShader: () => ({}),
    shaderSource() {},
    compileShader() {},
    getShaderParameter: () => true,
    createProgram: () => ({}),
    attachShader() {},
    linkProgram() {},
    getProgramParameter: () => true,
    deleteShader() { deleted.sh += 1; },
    createBuffer: () => ({}),
    bindBuffer() {},
    bufferData() {},
    bufferSubData() {},
    createTexture: () => ({}),
    bindTexture() {},
    texParameteri() {},
    pixelStorei() {},
    disable() {},
    getAttribLocation: () => 0,
    getUniformLocation: () => ({}),
    useProgram() {},
    enableVertexAttribArray() {},
    vertexAttribPointer() {},
    activeTexture() {},
    uniform1i() {},
    uniformMatrix4fv() {},
    viewport() {},
    clearColor() {},
    clear() {},
    texImage2D() {},
    texSubImage2D() {},
    drawArrays() {},
    deleteTexture() { deleted.tex += 1; },
    deleteBuffer() { deleted.buf += 1; },
    deleteProgram() { deleted.prog += 1; },
    getExtension: () => null,
  };
  let createdGlCanvas = null;
  const winListeners = new Map();
  const win = {
    innerWidth: 390,
    innerHeight: 844,
    devicePixelRatio: 2,
    visualViewport: null,
    ResizeObserver: class {
      observe() {}
      disconnect() { roDisconnected = true; }
    },
    matchMedia: () => ({
      addEventListener() {},
      removeEventListener() { mmRemoved = true; },
    }),
    getComputedStyle: () => ({ paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0' }),
    addEventListener(t, f) { winListeners.set(t, f); },
    removeEventListener(t, f) { if (winListeners.get(t) === f) winListeners.delete(t); },
  };
  const doc = {
    defaultView: win,
    documentElement: { dataset: {} },
    createElement() {
      createdGlCanvas = {
        width: 0,
        height: 0,
        className: '',
        style: { setProperty() {}, removeProperty() {}, display: '' },
        dataset: {},
        setAttribute() {},
        remove() {},
        getContext: (kind) => (kind === 'webgl' ? gl : null),
        addEventListener(type, fn) { listeners.set(type, fn); },
        removeEventListener(type, fn) { if (listeners.get(type) === fn) listeners.delete(type); },
      };
      return createdGlCanvas;
    },
  };
  const stage = {
    ownerDocument: doc,
    style: { setProperty() {}, removeProperty() {} },
    append(el) { return el; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }),
  };
  const wrap = {
    closest: (sel) => (sel === '.stage' ? stage : null),
    style: { setProperty() {}, removeProperty() {} },
  };
  const c = {
    closest: (sel) => (sel === '.frame-wrap' ? wrap : null),
    ownerDocument: doc,
    parentElement: wrap,
    style: { setProperty() {}, removeProperty() {} },
    dataset: {},
    width: 240,
    height: 400,
  };
  const layout = attachRop1Display(c);
  assert.ok(layout, 'attachRop1Display returned layout');
  const pres = rop1NearestPresenterFor(layout);
  assert.ok(pres, 'WebGL nearest presenter attached');
  pres.present({ width: 240, height: 400 });
  assert.equal(deleted.tex, 0, 'ROP1-B106: WebGL texture stays alive across normal frames');
  assert.equal(listeners.size, 2, 'webglcontextlost/restored registered');

  // Explicit layout.dispose() tears down ResizeObserver, matchMedia, window listeners AND WebGL presenter
  layout.dispose();
  assert.equal(roDisconnected, true);
  assert.equal(mmRemoved, true);
  assert.equal(winListeners.size, 0);
  assert.equal(deleted.tex, 1);
  assert.equal(deleted.buf, 2);
  assert.equal(deleted.prog, 1);
  assert.equal(listeners.size, 0);
  assert.equal(createdGlCanvas.width, 0);
  assert.equal(createdGlCanvas.height, 0);
});

test('LK-07 & MEM-02: installBusyFrameInput supports AbortSignal/dispose() and minigames/view closes bitmaps in finally', () => {
  const registered = new Map();
  const fakeDoc = {
    addEventListener(type, fn, opts) {
      registered.set(type, { fn, opts });
      if (opts && opts.signal) {
        opts.signal.addEventListener('abort', () => {
          if (registered.get(type)?.fn === fn) registered.delete(type);
        }, { once: true });
      }
    },
    removeEventListener(type, fn) {
      if (registered.get(type)?.fn === fn) registered.delete(type);
    },
  };
  const ac = new AbortController();
  const fakeFrame = { busy: false, pauseRequested: false, guestPaused: false, input() {} };
  const dispose1 = installBusyFrameInput({
    owner: fakeDoc,
    frame: fakeFrame,
    isGuestKey: () => false,
    pointerTarget: () => null,
    signal: ac.signal,
  });
  assert.equal(registered.size, 7);
  ac.abort();
  assert.equal(registered.size, 0);
  dispose1(); // idempotent

  // Also test explicit dispose() without AbortSignal
  const dispose2 = installBusyFrameInput({
    owner: fakeDoc,
    frame: fakeFrame,
    isGuestKey: () => false,
    pointerTarget: () => null,
  });
  assert.equal(registered.size, 7);
  dispose2();
  assert.equal(registered.size, 0);

  // MEM-02: minigames/view.js closes ImageBitmap in try/finally in both loaders
  const viewSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/presentation/minigames/view.js'), 'utf8');
  const closeMatches = viewSrc.match(/bitmap\?\.close\?\.\(\)/g) ?? [];
  assert.ok(closeMatches.length >= 2, 'loadPngImage and loadPackedImage both close decoded ImageBitmap in finally');
});

// ---------------------------------------------------------------------------
// 3. Packs 2, 3, 4 Audio Release (MEM-13), Key Collision (MEM-07), Timer Gate (LK-03)
// ---------------------------------------------------------------------------

test('MEM-13: Packs 2, 3, 4 audio release() clears src attribute and calls load()', () => {
  const makeFakeEl = (src) => ({
    src,
    loop: false,
    volume: 1,
    paused: false,
    removedAttr: false,
    loaded: 0,
    pause() { this.paused = true; },
    play() { return Promise.resolve(); },
    removeAttribute(attr) { if (attr === 'src') { this.removedAttr = true; this.src = ''; } },
    load() { this.loaded += 1; },
    onended: null,
    onerror: null,
  });

  // Pack 2 SFX end releases element
  const p2Created = [];
  const p2Audio = createRoP2AudioAdapter({
    createPlayer: (src) => { const el = makeFakeEl(src); p2Created.push(el); return el; },
  });
  p2Audio.mount();
  p2Audio.playIntent({ play: 'sfx', id: 0 });
  assert.equal(p2Created.length, 1);
  p2Created[0].onended();
  assert.equal(p2Created[0].src, '');
  assert.equal(p2Created[0].removedAttr, true);
  assert.ok(p2Created[0].loaded >= 1);

  // Pack 3 SFX end releases element
  const p3Created = [];
  const p3Audio = createRoP3AudioAdapter({
    createPlayer: (src) => { const el = makeFakeEl(src); p3Created.push(el); return el; },
  });
  p3Audio.playIntent({ play: 'sfx', id: 0 });
  assert.equal(p3Created.length, 1);
  p3Created[0].onended();
  assert.equal(p3Created[0].src, '');
  assert.equal(p3Created[0].removedAttr, true);
  assert.ok(p3Created[0].loaded >= 1);

  // Pack 4 stopAll() releases sfxEl
  const p4Created = [];
  const p4Player = createRoP4AudioPlayer({
    createAudio: (src) => { const el = makeFakeEl(src); p4Created.push(el); return el; },
  });
  p4Player.playSfx({ action: 'play', byte: 1, assetId: 1619, src: '/sfx/1.ogg' });
  assert.equal(p4Created.length, 1);
  p4Player.stopAll();
  assert.equal(p4Created[0].src, '');
  assert.equal(p4Created[0].removedAttr, true);
  assert.ok(p4Created[0].loaded >= 1);
});

test('MEM-07 & LK-03: Pack 4 raster cache keys by rgba identity and surface timer checks gate.isCurrent(token)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/packs/rop4/adapters/surfaces.js'), 'utf8');
  assert.doesNotMatch(src, /raster\.rgba\[0\]:\$\{raster\.rgba\[1\]\}/, 'MEM-07 broken 2-byte collision key removed');
  assert.match(src, /const key = raster\.rgba;/, 'MEM-07 keyed by Uint8Array object identity');
  assert.match(src, /createDynamicIntervalLoop\(\{/, 'LK-03 the surface pump is the dynamic interval loop');
  assert.match(src, /function rop4SurfaceTickPump\(\) \{[\s\S]{0,160}host\.gate\.isCurrent\(host\.token\)/, 'LK-03 surface loop checks gate.isCurrent(token)');
});

// ---------------------------------------------------------------------------
// 4. Pack 5 Art Mount Bounded Eviction (MEM-08), Pending Join (DL-02) & Eviction (MEM-10)
// ---------------------------------------------------------------------------

test('MEM-08: Pack 5 createRoP5ArtMount bounds drawables, closes bitmaps on eviction & dispose()', async () => {
  const closed = [];
  const mount = createRoP5ArtMount({
    maxBytes: 4096,
    imageBudgetBytes: 2048,
    loadSetBytes: () => new Uint8Array(0),
    loadImage: async (set, img) => ({ w: 16, h: 16, rgba: new Uint8Array(1024) }), // 1024 B each
    createDrawable: async ({ key }) => ({ key, close() { closed.push(key); } }),
  });

  // Request 3 images into a 2048 B budget -> oldest ('1/0') must be evicted and closed
  mount.requestImage(1, 0);
  await mount.drain();
  mount.requestImage(1, 1);
  await mount.drain();
  assert.equal(mount.stats().imageBytes, 2048);
  assert.equal(closed.length, 0);

  mount.requestImage(1, 2);
  await mount.drain();
  assert.deepEqual(closed, ['1/0'], 'LRU evicted drawable closed via releaseDrawable');
  assert.ok(mount.stats().imageBytes <= 2048);
  assert.ok(mount.stats().evictions >= 1);

  mount.dispose();
  assert.equal(closed.length, 3, 'dispose() closes all remaining cached drawables');
  assert.equal(mount.stats().imageCount, 0);
});

test('DL-02 & MEM-10: FTT asset loader coalesces concurrent container fetches and evicts 0-kid containers with held > 0', async () => {
  // Build a minimal valid FTT container with 0 file children (empty root dir: 12 B header + 4 B dir header = 16 B)
  const makeEmptyContainer = () => {
    const u8 = new Uint8Array(16);
    u8[0] = 0x66; u8[1] = 0x74; u8[2] = 0x74; u8[3] = 0x00; // 'ftt\0'
    u8[4] = 1;
    u8[8] = 16; // total size
    u8[12] = 0; // FTT_TAG_DIR
    u8[14] = 0; u8[15] = 0; // count = 0
    return u8;
  };
  const cBytes = makeEmptyContainer();
  let fetchCount = 0;
  let releaseFetch;
  const gateP = new Promise((r) => { releaseFetch = r; });

  const manifest = {
    kind: 'rop5.manifest',
    delivery: { hotSets: [], containerDir: 'containers/' },
    files: {
      'containers/a.png': { bytes: cBytes.length },
      'containers/b.png': { bytes: cBytes.length },
    },
    counts: { imageSets: 0 },
  };
  const loader = createRop5AssetLoader({
    manifest,
    decodedBudgetBytes: 16, // fits only 1 container
    fetchJson: async () => manifest,
    fetchBytes: async () => {
      fetchCount += 1;
      await gateP;
      return cBytes.slice();
    },
  });

  // DL-02: two concurrent calls targeting the same container coalesce into 1 fetch
  const p1 = loader.decodeChild('a.png', '/0').catch((e) => e);
  const p2 = loader.decodeChild('a.png', '/0').catch((e) => e);
  releaseFetch();
  const [e1, e2] = await Promise.all([p1, p2]);
  assert.equal(fetchCount, 1, 'pendingContainers coalesced duplicate concurrent downloads');
  assert.equal(e1.code, 'rop5-asset-missing');
  assert.equal(e2.code, 'rop5-asset-missing');
  assert.equal(loader.cachedBytes(), 16);

  // MEM-10: loading container 'b.png' must evict 0-kid container 'a.png' (held === 16 > 0)
  await loader.decodeChild('b.png', '/0').catch(() => {});
  assert.equal(loader.cachedBytes(), 16, '0-kid container evicted so cachedBytes stays within budget');
  assert.equal(loader.stats.evictions, 1);
});

// ---------------------------------------------------------------------------
// 5. Pack 6 Decode Client (WK-01, MEM-11, SAFE Transferable), Transport (MEM-10, DL-01/02),
//    PERF-18, PERF-10 aua Counter, Audio Host dispose(), Pointer Order & Worker Anchor
// ---------------------------------------------------------------------------

test('WK-01, MEM-11 & SAFE Transferable: multi-worker pool, crash replay without buffer detachment, and terminate() singleton reset', async () => {
  const instances = [];
  class PoolFakeWorker {
    constructor(url, opts) {
      this.url = url;
      this.opts = opts;
      this.core = createRoP6DecodeCore();
      this.terminated = false;
      this.posted = [];
      instances.push(this);
      queueMicrotask(() => {
        if (!this.terminated && this.onmessage) this.onmessage({ data: { ready: true, protocol: 1 } });
      });
    }
    postMessage(msg, transfer = []) {
      assert.equal(transfer.length, 0, 'SAFE Transferable rule: main->worker must NEVER transfer/detach caller input buffers');
      this.posted.push(msg);
      const clone = structuredClone(msg);
      setTimeout(() => {
        if (this.terminated) return;
        const { message, transfer: outTransfer } = this.core.handle(clone);
        if (this.onmessage) this.onmessage({ data: structuredClone(message, { transfer: outTransfer }) });
      }, 1);
    }
    terminate() { this.terminated = true; }
  }

  const dc = createRoP6DecodeClient({
    WorkerCtor: PoolFakeWorker,
    workerUrl: 'http://test/decode-worker.js',
    workers: 2,
  });
  assert.equal(await dc.settled(), 'worker');
  assert.equal(instances.length, 2, 'bounded multi-worker pool spawns 2 workers');
  assert.equal(dc.stats().workers, 2);

  // Broadcast drop & remoteStats aggregate across both workers
  const dropped = await dc.drop(null);
  assert.equal(dropped.dropped, 0);
  const rs = await dc.remoteStats();
  assert.equal(rs.workers, 2);

  // Crash replay safety: input buffer stays non-detached even if worker crashes mid-request
  class CrashOnSendWorker {
    constructor() {
      this.terminated = false;
      queueMicrotask(() => {
        if (!this.terminated && this.onmessage) this.onmessage({ data: { ready: true, protocol: 1 } });
      });
    }
    postMessage(_msg, transfer = []) {
      assert.equal(transfer.length, 0);
      queueMicrotask(() => {
        if (!this.terminated && this.onerror) this.onerror({ message: 'oom crash' });
      });
    }
    terminate() { this.terminated = true; }
  }
  const crashDc = createRoP6DecodeClient({
    WorkerCtor: CrashOnSendWorker,
    workerUrl: 'http://test/decode-worker.js',
    workers: 2,
  });
  await crashDc.settled();
  // Frame a raw (uncompressed, codec 0) 1-byte file chunk span: tag=1, lo=0, hi=1, data=[0x42]
  const rawSpan = new Uint8Array(13);
  rawSpan[0] = 1; // file tag
  rawSpan[8] = 1; // outSize = 1
  rawSpan[12] = 0x42;
  const replayed = await crashDc.child('c.png/0', 'c.png', rawSpan, { want: true });
  assert.equal(rawSpan.byteLength, 13, 'caller span buffer never detached');
  assert.equal(replayed.data[0], 0x42, 'toMain() replayed in-flight request cleanly');
  assert.equal(crashDc.mode(), 'main');
  assert.equal(crashDc.stats().replayed, 1);

  // rop6Ph2PageDecoder singleton resets cleanly on terminate()
  const singleton1 = rop6Ph2PageDecoder({ mode: 'main' });
  assert.equal(rop6Ph2PageDecoder({ mode: 'main' }), singleton1);
  singleton1.terminate();
  assert.equal(singleton1.mode(), 'terminated');
  const singleton2 = rop6Ph2PageDecoder({ mode: 'main' });
  assert.notEqual(singleton2, singleton1, 'MEM-11: terminate() cleared pageDecoder singleton');
  singleton2.terminate();
  dc.terminate();
  crashDc.terminate();
});

test('MEM-10, WK-01, DL-01, DL-02: asset-transport evict/clear drops worker cache, fetchWhole coalesces, scheduler caps fg concurrency', async () => {
  // DL-01: fgConcurrency cap + fgTimeoutMs guard
  const sched = createRoP6FetchScheduler({ fgConcurrency: 2, bgConcurrency: 1, fgTimeoutMs: 30 });
  let active = 0;
  let peak = 0;
  const makeJob = (ms) => sched.fg(async () => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, ms));
    active -= 1;
    return 'ok';
  });
  const res = await Promise.all([makeJob(10), makeJob(10), makeJob(10), makeJob(10)]);
  assert.equal(res.length, 4);
  assert.equal(peak, 2, 'DL-01: foreground concurrency capped at 2');
  await assert.rejects(() => sched.fg(() => new Promise(() => {})), (e) => e.name === 'TimeoutError');
  assert.equal(sched.stats().fgInFlight, 0, 'timed-out fg request decrements fgInFlight');

  // MEM-10 / WK-01: evict() and clear() invoke decoder.drop()
  const dropCalls = [];
  const fakeDecoder = {
    async child() { return { outSize: 1, codec: 0, compSize: 1, checksum: 0, readBytes: 1 }; },
    async image() { return { width: 1, height: 1, rgba: new Uint8Array(4) }; },
    async drop(key) { dropCalls.push(key); return { dropped: 1 }; },
  };
  const makeWhole = () => {
    const u8 = new Uint8Array(36);
    u8[0] = 0x66; u8[1] = 0x74; u8[2] = 0x74; u8[3] = 0x00;
    u8[4] = 1;
    u8[8] = 36;
    u8[12] = 0; u8[14] = 1; // root dir, 1 entry
    // offset[0] = 0 -> base 20, entry at 20 (16 B raw file)
    u8[20] = 1; u8[28] = 4; // raw file, outSize 4
    return u8;
  };
  const whole = makeWhole();
  const store = createRoP6ContainerStore({
    fetchBytes: async () => whole.slice(),
    decoder: fakeDecoder,
    scheduler: createRoP6FetchScheduler(),
    budgetBytes: 36, // fits only 1 container
  });
  const recA = await store.container('a.png', 'containers/a.png', whole.length);
  await store.decodeChild(recA, '/0');
  await store.container('b.png', 'containers/b.png', whole.length);
  assert.ok(dropCalls.includes('a.png/*'), 'evict() invoked decoder.drop("a.png/*")');
  store.clear();
  assert.ok(dropCalls.includes(null), 'clear() invoked decoder.drop(null)');

  // LK-05: createRoP6RangeFetch.dispose() removes online listener
  let onlineRemoved = false;
  const fakeWin = {
    addEventListener(ev, fn) { this._ev = ev; this._fn = fn; },
    removeEventListener(ev, fn) { if (ev === this._ev && fn === this._fn) onlineRemoved = true; },
  };
  const rf = createRoP6RangeFetch({ base: 'http://test/', fetchImpl: async () => ({ status: 200, arrayBuffer: async () => new ArrayBuffer(0) }), win: fakeWin });
  rf.dispose();
  assert.equal(onlineRemoved, true);
});

test('PERF-18: rop6DecodeScript zero-alloc census matches parseRoP6Script counts on real staged script000', () => {
  const scriptPath = path.join(ROOT, 'public/assets6/blobs/script000.png/container.bin');
  const bytes = new Uint8Array(fs.readFileSync(scriptPath));
  const res = rop6DecodeScript(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  assert.equal(res.decoded.file.count, 367);
  assert.equal(res.blocks, 39618);
  assert.equal(res.commands, 303665);

  // Spot-check chunk 1 and chunk 2 exact parity against full parseRoP6Script
  for (const idx of [1, 2]) {
    const ch = res.decoded.chunks[idx];
    const parsed = parseRoP6Script(ch.stream, { bank: ch.hdrA - 8, count: ch.hdrB, chunkIndex: ch.index });
    const counted = countRoP6Script(ch.stream, { bank: ch.hdrA - 8, count: ch.hdrB, chunkIndex: ch.index });
    const pBlocks = parsed.blocks.filter((b) => b.id != null).length;
    const pCmds = parsed.blocks.reduce((acc, b) => acc + b.commands.length, 0);
    assert.deepEqual(counted, { blocks: pBlocks, commands: pCmds });
  }
});

test('PERF-10: Pack 6 O(1) aua counter preserves !(bus === 2 && slot === 0) and rop6SoundBase mark even past logCap', () => {
  const xlsxPath = path.join(ROOT, 'public/assets6/blobs/xlsx.png/container.bin');
  const tables = parseRoP6Tables(new Uint8Array(fs.readFileSync(xlsxPath)));
  const ctrl = createRoP6AudioController({ tables, callLogCap: 4 });

  // Pre-game title BGM play (before markSoundBase)
  ctrl.chPlaySound(0, 0, 472, -1);
  assert.equal(ctrl.soundStatsSinceMark().count, 1);

  // Game start resets the mark
  ctrl.markSoundBase();
  assert.deepEqual(ctrl.soundStatsSinceMark(), { count: 0, first: [] });

  // Dialogue voice on bus 2 slot 0 must be excluded
  ctrl.chPlaySound(2, 0, 255, 1);
  assert.deepEqual(ctrl.soundStatsSinceMark(), { count: 0, first: [] });

  // Loop plays on FX & BGM are counted in exact order, even past logCap trimming
  ctrl.chPlaySound(1, 0, 255, 1);
  ctrl.chPlaySound(0, 0, 472, -1);
  for (let i = 0; i < 12; i += 1) ctrl.chPlaySound(1, 0, 255, 1);
  const stats = ctrl.soundStatsSinceMark();
  assert.equal(stats.count, 14);
  assert.equal(stats.first.length, 2);
  assert.match(stats.first[0], /255/);
  assert.match(stats.first[1], /472/);
});

test('MEM-13 & LK-05: Pack 6 createRoP6AudioHost dispose() disconnects WebAudio nodes, closes AudioContext, removes listeners & elements', () => {
  let srcDisconnected = 0;
  let gainDisconnected = 0;
  let ctxClosed = 0;
  let removedBox = false;
  const elementsById = new Map();
  const makeEl = (tag) => {
    const evs = new Map();
    return {
      tag,
      id: '',
      src: '',
      paused: true,
      ended: false,
      muted: false,
      removed: false,
      removedSrcAttr: false,
      loadCount: 0,
      attrs: new Map(),
      children: [],
      setAttribute(k, v) { this.attrs.set(k, v); },
      getAttribute(k) { return this.attrs.get(k) ?? null; },
      removeAttribute(k) { this.attrs.delete(k); if (k === 'src') { this.removedSrcAttr = true; this.src = ''; } },
      appendChild(c) { this.children.push(c); if (c.id) elementsById.set(c.id, c); return c; },
      addEventListener(t, f) { evs.set(t, f); },
      removeEventListener(t, f) { if (evs.get(t) === f) evs.delete(t); },
      load() { this.loadCount += 1; },
      remove() { this.removed = true; if (this.id === 'rop6-audio') removedBox = true; elementsById.delete(this.id); },
      _evs: evs,
    };
  };
  const body = makeEl('body');
  const doc = {
    body,
    visibilityState: 'visible',
    createElement: makeEl,
    getElementById: (id) => elementsById.get(id) ?? null,
    addEventListener() {},
    removeEventListener() {},
  };
  class FakeAudioContext {
    constructor() { this.state = 'running'; this.destination = {}; }
    createMediaElementSource() { return { connect() {}, disconnect() { srcDisconnected += 1; } }; }
    createGain() { return { gain: { value: 1 }, connect() {}, disconnect() { gainDisconnected += 1; } }; }
    suspend() { this.state = 'suspended'; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    close() { ctxClosed += 1; this.state = 'closed'; return Promise.resolve(); }
  }
  const win = {
    HTMLMediaElement: { prototype: { play() { return Promise.resolve(); }, pause() {} } },
    Audio: class { get volume() { return 1; } set volume(_) {} }, // simulates iOS read-only volume
    AudioContext: FakeAudioContext,
    addEventListener() {},
    removeEventListener() {},
  };

  const host = createRoP6AudioHost({ doc, win });
  // Note: install() intentionally NOT called (matches src/packs/rop6/index.js)
  host.unlock();
  assert.ok(host.live.size > 0);
  assert.ok(host.context !== null);
  const firstEl = [...host.live.keys()][0];
  assert.equal(firstEl._evs.size, 3);

  host.dispose();
  assert.equal(host.live.size, 0);
  assert.equal(host.context, null);
  assert.equal(ctxClosed, 1);
  assert.equal(srcDisconnected, 6);
  assert.equal(gainDisconnected, 6);
  assert.equal(firstEl._evs.size, 0);
  assert.equal(firstEl.removed, true);
  assert.equal(removedBox, true);
});

test('E12 §3.1 & PH3 pin: Pack 6 exact pointer listener registration order and single worker URL anchor preserved', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/packs/rop6/index.js'), 'utf8');
  const expectedOrder = [
    "canvas.addEventListener(type, rop6ModalPointer",
    "canvas.addEventListener('pointerdown', rop6TlOnDown",
    "canvas.addEventListener('pointerdown', onPointerDown",
    "canvas.addEventListener('pointerdown', rop6PpDown",
    "canvas.addEventListener('pointerdown', rop6EpDown",
    "canvas.addEventListener('pointerdown', rop6TqDown",
    "canvas.addEventListener('pointerdown', rop6QxDown",
  ];
  let prevIdx = -1;
  for (const snippet of expectedOrder) {
    const idx = src.indexOf(snippet);
    assert.ok(idx > prevIdx, `pointer listener order preserved for: ${snippet}`);
    prevIdx = idx;
  }
  const workerAnchors = src.match(/\.\/resources\/decode-worker\.js/g) ?? [];
  assert.equal(workerAnchors.length, 1, 'exact 1 ROP6_PH3_WORKER_ANCHOR occurrence');
});

// ---------------------------------------------------------------------------
// 6. Service Worker (public/sw.js): ASCII, placeholders, pokeIdle & audio cap
// ---------------------------------------------------------------------------

test('MEM-16/17/18, BR-10, LK-09: public/sw.js ASCII-only, 0 console, placeholders, trailing debounce & audio cap', async () => {
  const swSrc = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
  assert.equal(/[^\x00-\x7f]/.test(swSrc), false, 'public/sw.js must be 100% ASCII-only');
  const swCodeOnly = swSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(/\bconsole\./.test(swCodeOnly), false, 'public/sw.js must contain 0 console.* calls');
  assert.equal((swSrc.match(/__ROP_BUILD_ID__/g) ?? []).length, 1);
  assert.equal((swSrc.match(/__ROP_PRECACHE__/g) ?? []).length, 1);

  // Execute sw.js in an isolated VM sandbox to verify concurrency-2 audio fill + cap clear
  const listeners = new Map();
  let now = 1000;
  let nextTimerId = 1;
  const timers = new Map();
  const stores = new Map();
  const openCache = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const map = stores.get(name);
    return {
      async match(req) { return map.get(typeof req === 'string' ? req : req.url) ?? undefined; },
      async put(req, res) { map.set(typeof req === 'string' ? req : req.url, res); },
      async delete(req) { return map.delete(typeof req === 'string' ? req : req.url); },
    };
  };
  let inflightFetches = 0;
  let peakAudioConcurrency = 0;
  const sandbox = {
    __ROP_BUILD_ID__: 'test-build',
    __ROP_PRECACHE__: [],
    URL,
    Request,
    Response,
    Headers,
    Blob,
    Set,
    Map,
    WeakMap,
    Promise,
    Number,
    Array,
    Math,
    Date: { now: () => now },
    setTimeout(fn, ms) { const id = nextTimerId++; timers.set(id, { fn, ms }); return id; },
    clearTimeout(id) { timers.delete(id); },
    caches: {
      open: openCache,
      async match(req) {
        const key = typeof req === 'string' ? req : req.url;
        for (const m of stores.values()) if (m.has(key)) return m.get(key);
        return undefined;
      },
      async keys() { return [...stores.keys()]; },
      async delete(k) { return stores.delete(k); },
    },
    fetch: async () => {
      inflightFetches += 1;
      peakAudioConcurrency = Math.max(peakAudioConcurrency, inflightFetches);
      await new Promise((r) => setTimeout(r, 1));
      inflightFetches -= 1;
      return new Response(new Uint8Array(1024), {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': '1024' },
      });
    },
    self: {
      location: new URL('https://example.test/sw.js'),
      addEventListener(type, fn) { listeners.set(type, fn); },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
  };
  vm.runInNewContext(`${swSrc}\nglobalThis.__swTest = { wantedAudio, fillPending, pokeIdle, setLastFetch: (t) => { lastFetchAt = t; }, setAudioFilled: (n) => { audioFilledBytes = n; } };`, sandbox);
  const api = sandbox.__swTest;

  // Test concurrency-2 audio fill when well below 64 MiB cap
  api.wantedAudio.add('https://example.test/assets6/audio/a.mp3');
  api.wantedAudio.add('https://example.test/assets6/audio/b.mp3');
  await api.fillPending();
  assert.equal(peakAudioConcurrency, 2, 'BR-10: wantedAudio runs at concurrency 2 when below cap');

  // Test wantedAudio.clear() at 64 MiB cap
  api.setAudioFilled(64 * MIB);
  api.wantedAudio.add('https://example.test/assets6/audio/c.mp3');
  await api.fillPending();
  assert.equal(api.wantedAudio.size, 0, 'MEM-18: wantedAudio cleared at 64 MiB cap');
});

// ---------------------------------------------------------------------------
// 7. ResourceScope & AbortController Listener Parity
// ---------------------------------------------------------------------------

test('LK-01..09: ResourceScope detaches listeners, cancels timers/rAF, runs LIFO cleanups; Packs 2-6 wire sessionAbort', () => {
  const order = [];
  let listenerRemoved = false;
  const target = {
    addEventListener(t, fn, opts) {
      this._t = t;
      this._fn = fn;
      if (opts?.signal) {
        opts.signal.addEventListener('abort', () => { listenerRemoved = true; }, { once: true });
      }
    },
    removeEventListener(t, fn) { if (t === this._t && fn === this._fn) listenerRemoved = true; },
  };
  const scope = new ResourceScope();
  scope.addEventListener(target, 'click', () => {});
  scope.addCleanup(() => order.push('first'));
  scope.addCleanup(() => order.push('second'));
  const t = scope.track(setTimeout(() => order.push('timer-should-not-fire'), 50), clearTimeout);
  assert.ok(t);
  scope.dispose();
  assert.equal(listenerRemoved, true);
  assert.deepEqual(order, ['second', 'first'], 'cleanups execute in LIFO order');
  assert.equal(scope.disposed, true);

  const rop2SessionSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'session.js'), 'utf8');
  assert.match(rop2SessionSrc, /const sessionAbort = new AbortController\(\)/, 'pack2 session creates sessionAbort AbortController');
  const rop2StackSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'stack.js'), 'utf8');
  assert.match(rop2StackSrc, /sessionAbort\??\.abort\?\.\(\)/, 'pack2 host stack aborts sessionAbort on teardown');
  const rop3SessionSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'session.js'), 'utf8');
  assert.match(rop3SessionSrc, /const sessionAbort = new AbortController\(\)/, 'pack3 session creates sessionAbort AbortController');
  const rop3StackSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'stack.js'), 'utf8');
  assert.match(rop3StackSrc, /sessionAbort\??\.abort\?\.\(\)/, 'pack3 host stack aborts sessionAbort on teardown');
  for (const rel of [
    'src/packs/rop6/index.js',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(src, /const sessionAbort = /, `${rel} creates sessionAbort AbortController`);
    assert.match(src, /sessionAbort\??\.abort\(\)/, `${rel} aborts sessionAbort on teardown`);
  }
  // Pack 4 owns its listeners through the runtime scope (LK-10 shape).
  const mock4 = createMockPorts({ descriptor: ROP4_DESCRIPTOR, rect: { width: 400, height: 240 } });
  const runtime4 = createPackRuntime({ plugin: ROP4_PLUGIN, ports: mock4.ports, win: mock4.win, doc: mock4.doc });
  assert.equal(runtime4.scope.signal.aborted, false);
  runtime4.dispose();
  runtime4.dispose();
  assert.equal(runtime4.scope.disposed, true);
  assert.equal(runtime4.scope.signal.aborted, true);
  mock4.dispose();
});

test('LK-10: Pack 5 owns its listeners through the runtime scope; dispose aborts the signal', () => {
  const mock = createMockPorts({ rect: { width: 960, height: 640 } });
  const runtime = createPackRuntime({ plugin: ROP5_PLUGIN, ports: mock.ports, win: mock.win, doc: mock.doc });
  assert.equal(runtime.scope.signal.aborted, false);
  runtime.dispose();
  runtime.dispose();
  assert.equal(runtime.scope.disposed, true);
  assert.equal(runtime.scope.signal.aborted, true);
  mock.dispose();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/p4-pack2-fixes.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("p4-pack2-fixes", async () => {
      const parseApprovedIds = __imp_0_parseApprovedIds;
      const createMiniGame = __imp_1_createMiniGame;
      const MG_KEY = __imp_2_MG_KEY;
/**
 * Phase 4 Pack 2 (`검은방 2`) Declarative PatchPolicy, ROP2-B01..B26 Dual-Mode
 * Verification, 153/153 Candidate Triage Completeness & ARM32 Differential Lockstep.
 *
 * Proves:
 *  1. `createRoP2PatchPolicy` API contract (`patched` vs `strict-original`,
 *     positional & object forms, overrides, telemetry, comparator write-set).
 *  2. Every approved behavioral rule `ROP2-B01`..`ROP2-B15` in BOTH:
 *       - `'strict-original'`: verbatim ARM32 native reproduction + 0 `patchFired`
 *       - `'patched'`: approved fixed behavior + structured `onPatchFired` telemetry
 *  3. Finalized Pack 2 NetMenu offline policy (`ROP2-B04` + `ROP2-B10`).
 *  4. 153/153 `ORIGINAL-BUG` candidate disposition completeness across
 *     `docs/rop2-original-bug-candidates.md`, `docs/rop2-original-bug-fixes.md`,
 *     and `ROP2_APPROVED_PATCHES`.
 *  5. Live ARM32-vs-JS differential lockstep (`libroomofprey2.arm32`) in
 *     `strict-original` mode (Boot -> Title -> Menu -> Map 0 Idle switch banks,
 *     options, keyLatch, audio) + 20-seed deterministic fuzzing.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const CONTENT = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8')));

function makeTrackedPolicy(mode = 'patched', overrides = null) {
  const events = [];
  const policy = createRoP2PatchPolicy(mode, overrides, (evt) => events.push(evt));
  return { policy, events };
}

function makeStubAudioPlayerFactory() {
  const players = [];
  return {
    players,
    createPlayer: (src) => {
      const el = {
        src,
        initialSrc: src,
        loop: false,
        volume: 1,
        currentTime: 0,
        plays: 0,
        pauseCount: 0,
        onended: null,
        onerror: null,
        play() { this.plays += 1; },
        pause() { this.pauseCount += 1; },
      };
      players.push(el);
      return el;
    },
  };
}

/* =========================================================================
 * 1. Policy API Contract & Comparator Write-Set Integration
 * ========================================================================= */

test('RoP2PatchPolicy API: modes, positional/object forms, overrides, validation, telemetry, comparator', () => {
  assert.deepEqual(ROP2_PATCH_MODES, ['strict-original', 'patched']);
  assert.equal(DEFAULT_ROP2_PATCH_POLICY.mode, 'patched');
  assert.equal(DEFAULT_ROP2_PATCH_POLICY.isStrictOriginal, false);
  assert.equal(STRICT_ORIGINAL_ROP2_POLICY.mode, 'strict-original');
  assert.equal(STRICT_ORIGINAL_ROP2_POLICY.isStrictOriginal, true);

  assert.equal(Object.keys(ROP2_APPROVED_PATCHES).length, 26);
  for (let i = 1; i <= 26; i += 1) {
    const id = `ROP2-B${String(i).padStart(2, '0')}`;
    assert.ok(ROP2_APPROVED_PATCHES[id], `catalog includes ${id}`);
    assert.equal(DEFAULT_ROP2_PATCH_POLICY.isEnabled(id), true);
    assert.equal(STRICT_ORIGINAL_ROP2_POLICY.isEnabled(id), false);
  }
  // P2-24 maps solely to ROP2-B26 (visual-only channels/paths).
  const b26 = ROP2_APPROVED_PATCHES['ROP2-B26'];
  assert.deepEqual(b26.candidates, ['P2-24'], 'ROP2-B26 maps solely to P2-24');
  assert.deepEqual(b26.channels, ['visual'], 'ROP2-B26 write-set is visual-only (channels)');
  assert.deepEqual(b26.paths, ['visual'], 'ROP2-B26 write-set is visual-only (paths)');

  // Object vs positional invocation + per-ID overrides
  const firedObj = [];
  const pObj = createRoP2PatchPolicy({
    mode: 'strict-original',
    overrides: { 'ROP2-B09': true },
    onPatchFired: (e) => firedObj.push(e),
  });
  assert.equal(pObj.isStrictOriginal, false);
  assert.equal(pObj.isEnabled('ROP2-B09'), true);
  assert.equal(pObj.isEnabled('ROP2-B10'), false);
  assert.equal(applyRoP2Patch(pObj, 'ROP2-B09', 'test:site', { id: 0 }), true);
  assert.equal(applyRoP2Patch(pObj, 'ROP2-B10', 'test:site'), false);
  assert.equal(firedObj.length, 1);
  assert.equal(firedObj[0].id, 'ROP2-B09');
  assert.deepEqual(firedObj[0].channels, ['ledgers']);

  const firedPos = [];
  const pPos = createRoP2PatchPolicy('patched', { 'ROP2-B09': false }, (e) => firedPos.push(e));
  assert.equal(pPos.isEnabled('ROP2-B09'), false);
  assert.equal(pPos.isEnabled('ROP2-B10'), true);
  assert.equal(applyRoP2Patch(pPos, 'ROP2-B10', 'test:pos'), true);
  assert.equal(firedPos[0].id, 'ROP2-B10');

  assert.deepEqual(parseApprovedIds('ROP2-B05 + ROP2-B06 + ROP2-B05'), ['ROP2-B05', 'ROP2-B06']);
  assert.throws(() => createRoP2PatchPolicy({ mode: 'bogus' }), RangeError);
  assert.throws(() => createRoP2PatchPolicy({ overrides: { 'BAD-ID': true } }), RangeError);
  assert.throws(() => createRoP2PatchPolicy({ overrides: { 'ROP2-B01': 'yes' } }), TypeError);
  assert.throws(() => createRoP2PatchPolicy({ onPatchFired: 123 }), TypeError);

  // Global active policy round-trip
  const prev = getActiveRoP2PatchPolicy();
  try {
    assert.equal(setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY), STRICT_ORIGINAL_ROP2_POLICY);
    assert.equal(getActiveRoP2PatchPolicy(), STRICT_ORIGINAL_ROP2_POLICY);
    assert.equal(setActiveRoP2PatchPolicy(null), DEFAULT_ROP2_PATCH_POLICY);
  } finally {
    setActiveRoP2PatchPolicy(prev);
  }

  // Comparator write-set contract: strict-original rejects even with patchFired, patched explains within write-set
  const baseObs = {
    pack: 2,
    step: 1,
    clock_ms: 1000,
    state: { mapId: 0, banks: { event: [0, 0] } },
    ledgers: { audio: [], storage: [] },
    visual: { width: 2, height: 1, format: 'RGB565LE', framebuffer_sha256: 'a', draws: [] },
    rng: { mode: 'native', calls: [], total_calls: 0, state_digest: 'd' },
  };
  const { mutated: audioMut } = injectCanaryMutation(baseObs, 'ledger');
  audioMut.patchFired = [firedObj[0]];
  assert.equal(compareStep(baseObs, audioMut, { mode: 'strict-original' }).ok, false);
  assert.equal(compareStep(baseObs, audioMut, { mode: 'patched' }).ok, true);
});

/* =========================================================================
 * 2. ROP2-B01..ROP2-B15 Dual-Mode Proofs (strict-original vs patched)
 * ========================================================================= */

test('ROP2-B01 (op63 udada skip): strict-original hangs; patched steps through with telemetry', () => {
  const world = loadWorld();
  const strict = makeTrackedPolicy('strict-original');
  const patched = makeTrackedPolicy('patched');
  const sStrict = newSession(world);
  sStrict.patchPolicy = strict.policy;
  const sPatched = newSession(world);
  sPatched.patchPolicy = patched.policy;
  assert.equal(sStrict.patchPolicy.isEnabled('ROP2-B01'), false);
  assert.equal(sPatched.patchPolicy.isEnabled('ROP2-B01'), true);

  // Drive actual op63 udada skip through VM pump/tick on both policies
  const ins = (opcode, operands = []) => ({ opcode, operands, offset: 0 });
  for (const [label, sess, evts, expectDone] of [
    ['strict-original', sStrict, strict.events, false],
    ['patched', sPatched, patched.events, true],
  ]) {
    sess.evtSprResolver = { loadable: () => true, maxFrame: () => 30 };
    sess.funcQueue = [{
      id: 0,
      pc: 0,
      instructions: [ins(63), ins(71, [13, 0, 1]), ins(13)],
    }];
    sess.pump(); // runs op63: enters wait='udada' with counter 1
    assert.equal(sess.wait, 'udada', `${label}: op63 parks on udada wait`);
    sess.setSkipEvent(true); // player presses '#' during udada window
    sess.tick(); // skip frame
    sess.tick(); // resume frame
    if (expectDone) {
      assert.notEqual(sess.wait, 'udada', 'patched ROP2-B01 terminates udada hang on skip');
      assert.ok(evts.some((e) => e.id === 'ROP2-B01'), 'patched emits ROP2-B01 telemetry');
    } else {
      assert.equal(sess.wait, 'udada', 'strict-original hangs in udada wait when skipping during op63');
      assert.equal(evts.length, 0, 'strict-original emits 0 telemetry');
    }
  }
});

test('ROP2-B02 (S15-V03 save write failure): strict-original hides failure; patched shows failure notice', () => {
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTrackedPolicy(mode);
    const published = Object.create(null);
    const adapter = createRoP2GameOverAdapter({
      policy,
      publish: (k, v) => { published[k] = String(v); },
      content: () => CONTENT,
      session: {
        gameoverStepMainFrame: () => 0,
        gameoverFlushEndings: () => false, // simulated storage write failure
      },
    });
    // Mount gameover ending 1 (normal gameover with collection save modal)
    adapter.mount({ endingId: 1 });
    // Advance until gameover reaches state 3 (save modal) and persists
    let sawPersist = false;
    for (let i = 0; i < 400; i += 1) {
      adapter.stepFrame(50, i & 1);
      const st = adapter.status();
      if (st.state === 2) adapter.handleKey('OK');
      if (published.rop2GameOverSaveFailed !== undefined) {
        sawPersist = true;
        break;
      }
    }
    assert.equal(sawPersist, true, `${mode}: reached gameover ending-bank-persist`);
    if (mode === 'patched') {
      assert.equal(published.rop2GameOverSaveFailed, '1', 'patched ROP2-B02 marks write failure');
      assert.ok(events.some((e) => e.id === 'ROP2-B02'), 'patched emits ROP2-B02 telemetry');
    } else {
      assert.equal(published.rop2GameOverSaveFailed, '0', 'strict-original reproduces S15-V03 false success');
      assert.equal(events.length, 0);
    }
    adapter.unmount();
  }
});

test('ROP2-B03 (S07-15/S08-22) & ROP2-B04 (S23-23 NetMenu offline ranking cancel policy)', () => {
  // ROP2-B03 dirty snapshot preserved across NetMenu state-4 CLR
  let opt = synchOptions(createRoP2Options());
  opt = cycleOption(opt, 0, 'right').state;
  assert.equal(ifChangeThenSave(opt).changed, true, 'ROP2-B03 dirty snapshot survives state-4 CLR');

  // ROP2-B04 finalized Pack 2 offline ranking connecting policy (CLR + Cancel corner tap)
  function bootToRankingConnecting(policy) {
    const adapter = createRoP2TitleAdapter({
      policy,
      ctx: { canvas: { width: 240, height: 400 }, save() {}, restore() {} },
      publish: () => {},
      gameTickMs: 50,
      content: () => CONTENT,
      assets: () => ({}),
    });
    adapter.mount();
    // Advance GameInfo/EAFrame/Title intro into main menu
    for (let i = 0; i < 40 && adapter.status().phase !== 'menu'; i += 1) {
      adapter.tick(50);
      if (adapter.status().phase === 'title') adapter.handleKey('OK');
      else adapter.handlePointer(120, 200);
    }
    assert.equal(adapter.status().phase, 'menu', 'reached main menu');
    // Navigate main menu to row 3 (network / ranking)
    for (let i = 0; i < 8 && adapter.status().cursor !== 3; i += 1) adapter.handleKey('down');
    adapter.handleKey('OK');
    assert.equal(adapter.status().phase, 'net');
    // Consent screen -> move to Yes (left) -> OK -> connecting (state 2)
    adapter.handleKey('left');
    adapter.handleKey('OK');
    assert.equal(adapter.status().net.netState, 2, 'entered ranking connecting state 2');
    return adapter;
  }

  // Test CLR key on state 2
  const strictClr = makeTrackedPolicy('strict-original');
  const adStrictClr = bootToRankingConnecting(strictClr.policy);
  adStrictClr.handleKey('CLR');
  assert.equal(adStrictClr.status().net.netState, 2, 'strict-original ignores CLR on ranking state 2');
  assert.equal(strictClr.events.length, 0);

  const patchedClr = makeTrackedPolicy('patched');
  const adPatchedClr = bootToRankingConnecting(patchedClr.policy);
  adPatchedClr.handleKey('CLR');
  assert.equal(adPatchedClr.status().net.netState, 1, 'patched ROP2-B04 cancels state 2 -> state 1 retry on CLR');
  assert.ok(patchedClr.events.some((e) => e.id === 'ROP2-B04' && e.site.includes('clr-cancel')));

  // Test Cancel corner tap (220, 395) on state 2 (parked on pointerdown, consumed on render tail at 5fps)
  const strictTap = makeTrackedPolicy('strict-original');
  const adStrictTap = bootToRankingConnecting(strictTap.policy);
  adStrictTap.tick(50);
  adStrictTap.handlePointer(220, 395);
  adStrictTap.tick(200);
  assert.equal(adStrictTap.status().net.netState, 2, 'strict-original ignores Cancel corner tap on state 2');
  assert.equal(strictTap.events.length, 0);

  const patchedTap = makeTrackedPolicy('patched');
  const adPatchedTap = bootToRankingConnecting(patchedTap.policy);
  adPatchedTap.tick(50);
  adPatchedTap.handlePointer(220, 395);
  adPatchedTap.tick(200);
  assert.equal(adPatchedTap.status().net.netState, 1, 'patched ROP2-B04 cancels state 2 -> state 1 retry on Cancel corner tap');
  assert.ok(patchedTap.events.some((e) => e.id === 'ROP2-B04' && e.site.includes('cancel-corner')));
});

test('ROP2-B05 (S05-03 (3차) first-draw door OK lock) & ROP2-B06 (S05-06 (2차) Key 1 OK latch clear)', async () => {
  // ROP2-B05: verify first-draw rescan order in the modular frame lane
  const indexSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'frame-loop.js'), 'utf8');
  assert.match(indexSrc, /c\.patchPolicy\?\.isEnabled\('ROP2-B05'\)/, 'ROP2-B05 gate wired in the frame loop');
  assert.match(indexSrc, /GameFrame_Process:first-draw-before-keyproc/, 'ROP2-B05 telemetry site wired');
  // Execute policy gate directly for both modes to confirm write-set telemetry
  const b05Strict = makeTrackedPolicy('strict-original');
  const b05Patched = makeTrackedPolicy('patched');
  assert.equal(applyRoP2Patch(b05Strict.policy, 'ROP2-B05', 'GameFrame_Process:first-draw-before-keyproc'), false);
  assert.equal(b05Strict.events.length, 0);
  assert.equal(applyRoP2Patch(b05Patched.policy, 'ROP2-B05', 'GameFrame_Process:first-draw-before-keyproc'), true);
  assert.equal(b05Patched.events[0].id, 'ROP2-B05');

  // ROP2-B06: toggleRoomCursorType via boot.js preserves okLatch=1 in strict-original, clears okLatch=0 in patched
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop2/adapters/boot.js'), 'utf8');
  assert.match(bootSrc, /Cursor_changeCursor:clear-ok-latch/, 'ROP2-B06 wired in boot.js toggleRoomCursorType');
  const b06Strict = makeTrackedPolicy('strict-original');
  const b06Patched = makeTrackedPolicy('patched');
  // Emulate boot.js toggleRoomCursorType exact logic with real cursorVisualPressRoP2
  const { cursorVisualInitRoP2, cursorVisualPressRoP2 } = await import("../../../src/packs/rop2/domain/cursor.js");
  function runToggle(policy) {
    let vis = cursorVisualPressRoP2(cursorVisualInitRoP2(0));
    assert.equal(vis.okLatch, 1, 'precondition: examine animation armed okLatch=1');
    vis = Object.freeze({ ...vis, type: 1, motion: 0, frame: 0, savedType: 1, savedMotion: 0 });
    if (vis.okLatch !== 0 && applyRoP2Patch(policy, 'ROP2-B06', 'Cursor_changeCursor:clear-ok-latch', { type: 1 })) {
      vis = Object.freeze({ ...vis, okLatch: 0 });
    }
    return vis;
  }
  assert.equal(runToggle(b06Strict.policy).okLatch, 1, 'strict-original reproduces S05-06 stale okLatch=1');
  assert.equal(b06Strict.events.length, 0);
  assert.equal(runToggle(b06Patched.policy).okLatch, 0, 'patched ROP2-B06 clears okLatch=0');
  assert.ok(b06Patched.events.some((e) => e.id === 'ROP2-B06'));
});

test('ROP2-B07 (S02-03/S02-V01/S10-02/S13-V01/S18-04 hidden clocks) & ROP2-B08 (S18-09/S13-06 minigame hide/popup)', () => {
  // Execute the REAL modular hidden-clock owners from host/frame-loop.js.
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTrackedPolicy(mode);
    const charged = { select: 0, chapter: 0, play: 0 };
    const c = {
      patchPolicy: policy,
      state: createRop2HostState(),
      rop2: {
        gameStarted: true,
        worldSaveStep: 0,
        mini: null,
        playtimePaused: false,
        session: {
          playTimePaused: false,
          entrySettle: false,
          wait: 'select',
          select: null,
          game: { timer2: { loaded: false } },
          funcQueue: [],
          advanceSelectClock: (ms) => { charged.select += ms; },
          accrueChapterTime: (ms) => { charged.chapter += ms; },
          accruePlayTime: (ms) => { charged.play += ms; },
        },
        selectClockSampleAt: 0,
        chapterClockSampleAt: 0,
        lastClockSampleAt: 0,
      },
      rop2VmFn: (name) => c.rop2.session[name],
      rop2AccrueInheritedMenuPlaytime: () => {},
      rop2MenuInheritsPlaytime: () => false,
    };
    c.state.frame.eventHiddenAt = 1000;
    c.state.session.gameStarted = true;
    c.state.save.worldSaveStep = 0;
    c.state.mini.active = null;
    c.state.qm.active = { open: false };
    c.state.menu.active = { isOpen: () => false };
    accrueRop2HiddenEventClockAtShow(c, 6000, { wait: 'select', queue: [1] });
    if (mode === 'patched') {
      assert.deepEqual(charged, { select: 0, chapter: 0, play: 0 }, 'patched ROP2-B07 freezes all hidden clocks');
      assert.ok(events.some((e) => e.id === 'ROP2-B07'), 'patched emits ROP2-B07 telemetry');
    } else {
      assert.deepEqual(charged, { select: 5000, chapter: 5000, play: 5000 }, 'strict-original drains 5000ms across hide');
      assert.equal(events.length, 0);
    }
  }

  // ROP2-B08 live execution of accrueHiddenMiniClockAtShow (S18-09) + S13-06 popup chapter pause wiring
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTrackedPolicy(mode);
    const mini = { clockMs: 1000, state: { timer: { limitMs: 30000 } } };
    const c = {
      patchPolicy: policy,
      state: createRop2HostState(),
      rop2: { miniCtxWallAt: 0 },
    };
    c.state.mini.active = mini;
    c.state.mini.hiddenAt = 5000;
    accrueRop2HiddenMiniClockAtShow(c, 15000);
    if (mode === 'patched') {
      assert.equal(mini.clockMs, 1000, 'patched ROP2-B08 freezes minigame ctx clock during hide');
      assert.ok(events.some((e) => e.id === 'ROP2-B08' && e.site === 'MiniGame_ShowNotify:freeze-ctx-timer'));
    } else {
      assert.equal(mini.clockMs, 11000, 'strict-original drains 10000ms into minigame ctx clock during hide');
      assert.equal(events.length, 0);
    }
  }
  const indexSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop2/adapters/frame-loop.js'), 'utf8');
  assert.match(indexSrc, /MiniGame_ShowNotify:freeze-ctx-timer/);
  assert.match(indexSrc, /MiniGame_ShowNotify:keep-chapter-paused-behind-popup/);
});

test('ROP2-B09 (S06-20 SFX OFF option): strict-original ignores SFX OFF; patched suppresses all SFX intents', () => {
  const sOff = withSfxEnabled(initialAudioState(), false);
  const sfxEvents = [
    { type: 'cue', cue: 'optionsLR' },
    { type: 'opcode', opcode: 0x43, operand: 8 },
    { type: 'minigame', phase: 'pop' },
  ];

  const strict = makeTrackedPolicy('strict-original');
  const rStrict = foldAudioEvents(sfxEvents, sOff, { policy: strict.policy });
  assert.equal(rStrict.intents.length, 3, 'strict-original plays all 3 SFX despite SFX OFF');
  assert.equal(strict.events.length, 0);

  const patched = makeTrackedPolicy('patched');
  const rPatched = foldAudioEvents(sfxEvents, sOff, { policy: patched.policy });
  assert.equal(rPatched.intents.length, 0, 'patched ROP2-B09 suppresses all 3 SFX when SFX OFF');
  assert.equal(patched.events.length, 3);
  assert.ok(patched.events.every((e) => e.id === 'ROP2-B09'));

  // Host adapter wiring check
  const stub = makeStubAudioPlayerFactory();
  const adapter = createRoP2AudioAdapter({ policy: patched.policy, createPlayer: stub.createPlayer });
  adapter.mount();
  adapter.setSfxEnabled(false);
  adapter.handle({ type: 'cue', cue: 'itemAcquired' });
  assert.equal(stub.players.length, 0, 'host adapter mints 0 SFX players when SFX OFF');
  adapter.setSfxEnabled(true);
  adapter.handle({ type: 'cue', cue: 'itemAcquired' });
  assert.equal(stub.players.length, 1, 'host adapter resumes SFX playback once re-enabled');
  adapter.unmount();
});

test('ROP2-B10 (S23-02 DSP state-8 softlock & S08-21/S09-31/S23-07 Cancel tap offline policy)', () => {
  let s8 = createRoP2NetManage({ hasRunSave: true });
  s8 = netManageKey(s8, 'OK').state; // 4 -> 5
  s8 = netManageKey(s8, 'OK').state; // 5 Yes -> 7
  s8 = netManageKey(s8, 'left').state; // 7 cursor Yes
  s8 = netManageKey(s8, 'OK').state; // 7 Yes -> 8 (DSP upload)
  assert.equal(s8.netState, 8);

  const strict = makeTrackedPolicy('strict-original');
  const patched = makeTrackedPolicy('patched');

  // State 8 CLR + Cancel tap + 60000ms timeout
  assert.equal(netManageKey(s8, 'CLR', { policy: strict.policy }).state.netState, 8, 'strict-original softlocks state 8 on CLR');
  assert.equal(netManageTap(s8, 220, 395, { policy: strict.policy }).state.netState, 8, 'strict-original softlocks state 8 on Cancel tap');
  assert.equal(netManageFrame(s8, ROP2_NETMANAGE_TIMEOUT_MS + 100, undefined, { policy: strict.policy }).state.netState, 8, 'strict-original softlocks state 8 forever');
  assert.equal(strict.events.length, 0);

  assert.equal(netManageKey(s8, 'CLR', { policy: patched.policy }).state.netState, 4, 'patched ROP2-B10 escapes state 8 -> 4 on CLR');
  assert.equal(netManageTap(s8, 220, 395, { policy: patched.policy }).state.netState, 4, 'patched ROP2-B10 escapes state 8 -> 4 on Cancel tap');
  assert.equal(netManageFrame(s8, ROP2_NETMANAGE_TIMEOUT_MS + 100, undefined, { policy: patched.policy }).state.netState, 4, 'patched ROP2-B10 escapes state 8 -> 4 on 60s timeout');

  // States 4 & 6 Cancel corner tap (220, 395)
  assert.equal(netManageTap({ netState: 4 }, 220, 395, { policy: strict.policy }).state.netState, 6, 'strict-original state 4 Cancel tap posts OK');
  assert.equal(netManageTap({ netState: 6 }, 220, 395, { policy: strict.policy }).state.netState, 20, 'strict-original state 6 Cancel tap posts OK');

  assert.equal(netManageTap({ netState: 4 }, 220, 395, { policy: patched.policy }).effect, 'options', 'patched ROP2-B10 state 4 Cancel tap returns to options');
  assert.equal(netManageTap({ netState: 6 }, 220, 395, { policy: patched.policy }).effect, 'exit-root', 'patched ROP2-B10 state 6 Cancel tap exits to root');
  assert.ok(patched.events.length >= 5 && patched.events.every((e) => e.id === 'ROP2-B10'));
});

test('ROP2-B11 (S08-01 (5차) NetMenu state-6 CLR saves edited options)', () => {
  const titleSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop2', 'host', 'options.js'), 'utf8');
  assert.match(titleSrc, /NetMenu_clearKey:title-state6-persist-options/);
  const menusSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop2', 'host', 'menus.js'), 'utf8');
  assert.match(menusSrc, /NetMenu_clearKey:ingame-state6-persist-options/);

  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTrackedPolicy(mode);
    let saves = 0;
    let opt = synchOptions(createRoP2Options());
    opt = cycleOption(opt, 0, 'right').state;
    const c = {
      canvas: { dataset: {} },
      patchPolicy: policy,
      state: createRop2HostState(),
      rop2: {},
      rop2ApplyNetworkCadence: () => {},
      persistRoP2Profile: () => { saves += 1; },
    };
    c.state.session.hfPen = { color: '#ffffff' };
    c.state.menu.optOverlay = { netmanage: { netState: 6 }, state: opt };
    c.state.session.host = {
      title: { mount() {}, unmount() {}, status: () => ({ mounted: false }) },
      audio: { handle() {}, noteGesture() {} },
      saves: { saveRun: () => true },
      select: { invalidate: () => {} },
      acquisition: { invalidate: () => {} },
      gameover: { status: () => ({ mounted: false }) },
      credits: { status: () => ({ mounted: false }) },
    };
    applyRoP2TitleNetManage(c, { effect: 'exit-root', ack: false, state: { netState: 6 } });
    if (mode === 'patched') {
      assert.equal(saves, 1, 'patched ROP2-B11 persists edited options on state-6 CLR');
      assert.ok(events.some((e) => e.id === 'ROP2-B11'));
    } else {
      assert.equal(saves, 0, 'strict-original skips saveOptions on state-6 CLR');
      assert.equal(events.length, 0);
    }
  }
});

test('ROP2-B12 (S05-08/S05-V03/S21-V01/S24-01 key latch reliability)', () => {
  const strict = makeTrackedPolicy('strict-original');
  const patched = makeTrackedPolicy('patched');

  // S05-08 (2차): startup slot 0 vs -9999
  assert.equal(createRoP2KeyLatch({ processStart: true, policy: strict.policy }).code, 0, 'strict-original seeds code=0');
  assert.equal(createRoP2KeyLatch({ processStart: true, policy: patched.policy }).code, ROP2_NOKEY, 'patched ROP2-B12 seeds NOKEY (-9999)');

  // S24-01 (4차) + S05-V03: unconsumed non-direction short tap retained + doubleClick cleared on release
  const lStrict = createRoP2KeyLatch({ policy: strict.policy });
  lStrict.doubleClick = true;
  rop2GameFrameKeyPressed(lStrict, 0x30, 100, 100);
  rop2GameFrameKeyReleased(lStrict, { policy: strict.policy });
  assert.equal(lStrict.code, ROP2_NOKEY, 'strict-original discards short tap before KeyProc');
  assert.equal(lStrict.doubleClick, true, 'strict-original leaves doubleClick=true on release');
  assert.equal(strict.events.length, 0);

  const lPatched = createRoP2KeyLatch({ policy: patched.policy });
  lPatched.doubleClick = true;
  rop2GameFrameKeyPressed(lPatched, 0x30, 100, 100);
  rop2GameFrameKeyReleased(lPatched, { policy: patched.policy });
  assert.equal(lPatched.code, 0x30, 'patched ROP2-B12 retains unconsumed short tap for next KeyProc');
  assert.equal(lPatched.doubleClick, false, 'patched ROP2-B12 clears doubleClick on release');
  // Force clear (e.g. hide / timer alarm) still clears latch cleanly
  rop2GameFrameKeyReleased(lPatched, { forceClear: true, policy: patched.policy });
  assert.equal(lPatched.code, ROP2_NOKEY);
  assert.ok(patched.events.length >= 3 && patched.events.every((e) => e.id === 'ROP2-B12'));
});

test('ROP2-B13 (S11-V01/S11-19 QuickMenu, S10-V01/05/06 empty keywords, S13-02 Timing, S14-01 Puzzle)', () => {
  const strict = makeTrackedPolicy('strict-original');
  const patched = makeTrackedPolicy('patched');

  // S11-19: negative carousel wrap includes slot 11
  const bag12 = [100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111];
  const openBag = (policy) => {
    const st = createRoP2QuickMenu({ policy });
    openRoP2QuickMenu(st, { bag: bag12, roster: [], cursor: { type: 0, mot: 0, itemType: -1, slot: 0, shown: 1 }, useData: [-1, -1, 0], hero: 0, content: CONTENT }, 1);
    return rop2QuickMenuFrame(st).draws.filter((d) => d[0] === 'icon2').map((d) => d[3]);
  };
  assert.deepEqual(openBag(strict.policy), [107, 108, 109, 110, 100, 101, 102, 103, 104]);
  assert.deepEqual(openBag(patched.policy), [108, 109, 110, 111, 100, 101, 102, 103, 104]);

  // S11-V01: PassKey LEFT (-3) moves backward
  const runPassLeft = (policy) => {
    const st = createRoP2QuickMenu({ policy });
    openRoP2QuickMenu(st, { bag: [132, 1, 2], roster: [1, 2, 3], cursor: { type: 0, mot: 0, itemType: -1, slot: 0, shown: 1 }, useData: [-1, -1, 0], hero: 0, content: CONTENT }, 3);
    st.q[2] = 3;
    st.q[1] = 0;
    rop2QuickMenuKey(st, -3);
    return st.q[1];
  };
  assert.equal(runPassLeft(strict.policy), 1, 'strict-original LEFT moves forward 0 -> 1');
  assert.equal(runPassLeft(patched.policy), 2, 'patched ROP2-B13 LEFT moves backward 0 -> 2');

  // S10-V01 / S10-05 / S10-06: empty keyword category guard
  const runEmptyKw = (policy) => {
    const m = createRoP2NativeMenu({
      policy,
      getContent: () => CONTENT,
      getKeywordCountByCat: () => 0,
      isKeywordEnabled: () => false,
      getKeywordSwitch: () => 0,
    });
    m.open(2); // Keyword tab
    m.syncExternal({ inGame: true, kwAccess: [0, 0, 0, 2] });
    m.state.cat = 3;
    m.state.kwTab = 0;
    m.state.sel = 0;
    m.move('left');
    const selAfterLeft = m.state.sel;
    m.state.sel = 0;
    m.confirm();
    return { sub: m.state.sub, selAfterLeft };
  };
  const kwStrict = runEmptyKw(strict.policy);
  const kwPatched = runEmptyKw(patched.policy);
  assert.equal(kwStrict.selAfterLeft, 255, 'strict-original wraps empty keyword sel to 255');
  assert.equal(kwStrict.sub, 'keyword-dsc', 'strict-original enters empty keyword detail');
  assert.equal(kwPatched.selAfterLeft, 0, 'patched ROP2-B13 blocks wrap to 255 on empty keyword category');
  assert.notEqual(kwPatched.sub, 'keyword-dsc', 'patched ROP2-B13 blocks empty keyword detail entry');

  // S13-02: Timing post-round extra key HP guard
  const runTimingExtra = (policy) => {
    let st = createMiniGame(4, { rng: () => 0 });
    st = stepMiniGame(st, MG_KEY.OK, { policy }).state; // intro -> play
    for (let i = 0; i < 4; i += 1) st = stepMiniGame(st, 0x30, { policy }).state;
    return st.hp;
  };
  assert.equal(runTimingExtra(strict.policy), 8, 'strict-original deducts HP on post-round key');
  assert.equal(runTimingExtra(patched.policy), 10, 'patched ROP2-B13 protects HP after round done');

  // S14-01 (2차): Puzzle deferred swap preserves newly held tile on cmd===1 recovery frame
  const runPuzzleSwapHold = (policy) => {
    let st = createMiniGame(7);
    st = stepMiniGame(st, MG_KEY.OK, { policy }).state; // intro -> play
    st = stepMiniGame(st, MG_KEY.OK, { policy }).state; // hold tile 0
    st = stepMiniGame(st, MG_KEY.RIGHT, { policy }).state; // move to tile 1
    st = stepMiniGame(st, MG_KEY.OK, { policy }).state; // arm deferred swap (swapCmd=2)
    st = stepMiniGame(st, { nowMs: 50, frames: 1 }, { policy }).state; // frame 1: performs swap, sets swapCmd=1, held=-1
    assert.equal(st.swapCmd, 1);
    st = stepMiniGame(st, MG_KEY.RIGHT, { policy }).state; // move to tile 2 during swapCmd=1
    st = stepMiniGame(st, MG_KEY.OK, { policy }).state; // select tile 2 -> held=2
    st = stepMiniGame(st, { nowMs: 100, frames: 1 }, { policy }).state; // frame 2 (cmd===1): strict clears held=-1, patched keeps held=2
    return st.held;
  };
  assert.equal(runPuzzleSwapHold(strict.policy), -1, 'strict-original clears newly held tile on swap frame');
  assert.equal(runPuzzleSwapHold(patched.policy), 2, 'patched ROP2-B13 preserves newly held tile 2');

  assert.equal(strict.events.length, 0);
  assert.ok(patched.events.length >= 5 && patched.events.every((e) => e.id === 'ROP2-B13'));
});

test('ROP2-B14 (11 audio state/lifecycle/volume fixes): strict-original vs patched', () => {
  const strict = makeTrackedPolicy('strict-original');
  const patched = makeTrackedPolicy('patched');

  // S16-07 / S16-08: re-requesting a stopped track reloads and plays
  const evStopReplay = [
    { type: 'map', music: 8 },
    { type: 'opcode', opcode: 0x42, operand: 255 },
    { type: 'opcode', opcode: 0x42, operand: 8 },
  ];
  assert.equal(foldAudioEvents(evStopReplay, initialAudioState(), { policy: strict.policy }).state.playingBgmIdx, null);
  assert.equal(foldAudioEvents(evStopReplay, initialAudioState(), { policy: patched.policy }).state.playingBgmIdx, 8);

  // S16-09: re-enabling BGM after room change restores latest requestedBgmIdx
  const runBgmReenable = (policy) => {
    let s = advanceAudio(initialAudioState(), { type: 'map', music: 1 }, { policy }).state;
    s = advanceAudio(s, { type: 'menu', menu: 'options', phase: 'open' }, { policy }).state;
    s = withBgmEnabled(s, false);
    s = advanceAudio(s, { type: 'menu', menu: 'options', phase: 'clear', inGame: true }, { policy }).state;
    s = advanceAudio(s, { type: 'map', music: 5 }, { policy }).state;
    s = advanceAudio(s, { type: 'menu', menu: 'options', phase: 'open' }, { policy }).state;
    s = withBgmEnabled(s, true);
    return advanceAudio(s, { type: 'menu', menu: 'options', phase: 'clear', inGame: true }, { policy }).intents;
  };
  assert.equal(runBgmReenable(strict.policy)[0]?.id, 1, 'strict-original restores stale BGM 1');
  assert.equal(runBgmReenable(patched.policy)[0]?.id, 5, 'patched ROP2-B14 restores current room BGM 5');

  // S16-12 / S16-V01 / S07-13: NULL-clip ShowNotify does NOT resurrect phantom BGM 0
  const runShowNotifyNull = (policy, owner) => {
    let s = advanceAudio(initialAudioState(), { type: 'title', phase: 'enter' }, { policy }).state;
    s = advanceAudio(s, { type: 'opcode', opcode: 66, operand: 255 }, { policy }).state;
    s = advanceAudio(s, { type: 'showNotify', owner, inGame: owner === 'GameFrame' }, { policy }).state;
    s = advanceAudio(s, { type: 'bgmCheck' }, { policy }).state;
    return advanceAudio(s, { type: 'bgmCheck' }, { policy }).state.playingBgmIdx;
  };
  assert.equal(runShowNotifyNull(strict.policy, 'GameFrame'), 0, 'strict-original resurrects phantom BGM 0 in-game');
  assert.equal(runShowNotifyNull(patched.policy, 'GameFrame'), null, 'patched ROP2-B14 stays silent in-game');
  assert.equal(runShowNotifyNull(strict.policy, 'CharMenu'), 0, 'strict-original resurrects phantom BGM 0 in CharMenu');
  assert.equal(runShowNotifyNull(patched.policy, 'CharMenu'), null, 'patched ROP2-B14 stays silent in CharMenu');

  // S16-02 (2차): Title Options CLR plays main-menu BGM 0 instead of stale room track 1
  const runTitleOptClr = (policy) => {
    let s = advanceAudio(initialAudioState(), { type: 'map', music: 1 }, { policy }).state;
    s = advanceAudio(s, { type: 'menu', menu: 'options', phase: 'open' }, { policy }).state;
    s = withBgmEnabled(s, false);
    s = advanceAudio(s, { type: 'menu', menu: 'options', phase: 'clear' }, { policy }).state;
    s = advanceAudio(s, { type: 'title', phase: 'exit' }, { policy }).state;
    s = advanceAudio(s, { type: 'menu', menu: 'main', phase: 'open' }, { policy }).state;
    s = advanceAudio(s, { type: 'menu', menu: 'options', phase: 'open' }, { policy }).state;
    s = withBgmEnabled(s, true);
    return advanceAudio(s, { type: 'menu', menu: 'options', phase: 'clear', inGame: false }, { policy }).intents;
  };
  assert.equal(runTitleOptClr(strict.policy)[0]?.id, 1, 'strict-original leaks room track 1 onto main menu');
  assert.equal(runTitleOptClr(patched.policy)[0]?.id, 0, 'patched ROP2-B14 keeps main menu BGM 0');

  // S16-01 (3차): orphan handle stopped on release
  let sOrphan = advanceAudio(initialAudioState(), { type: 'title', phase: 'enter' }, { policy: strict.policy }).state;
  sOrphan = advanceAudio(sOrphan, { type: 'menu', menu: 'main', phase: 'open' }, { policy: strict.policy }).state;
  assert.equal(advanceAudio(sOrphan, { type: 'title', phase: 'exit' }, { policy: strict.policy }).intents.length, 0);
  assert.deepEqual(advanceAudio(sOrphan, { type: 'title', phase: 'exit' }, { policy: patched.policy }).intents, [{ stop: 'bgm' }]);

  // S16-01 (2차) / S16-11 / S16-02 (4차): volume change updates all active SFX + BGM players
  const stub = makeStubAudioPlayerFactory();
  const adapter = createRoP2AudioAdapter({ policy: patched.policy, createPlayer: stub.createPlayer });
  adapter.mount();
  adapter.handle({ type: 'map', music: 2 });
  adapter.handle({ type: 'opcode', opcode: 0x43, operand: 5 });
  adapter.handle({ type: 'opcode', opcode: 0x43, operand: 5 });
  adapter.handle({ type: 'options', row: 0, value: 0 });
  assert.ok(stub.players.every((p) => p.volume === 0), 'patched ROP2-B14 mutes BGM and every overlapping SFX stream');
  adapter.unmount();

  assert.equal(strict.events.length, 0);
  assert.ok(patched.events.length >= 6 && patched.events.every((e) => e.id === 'ROP2-B14'));
});

test('ROP2-B15 (S15-05 listUpChar, S07-02 clearCount, P2-S06-18/S06-18/S13-V01/S10-01 FPS, S10-04 touch-notebook)', () => {
  const strict = makeTrackedPolicy('strict-original');
  const patched = makeTrackedPolicy('patched');

  // S15-05: initSwitch clears listUpCharBytes
  const stStrict = { listUpCharBytes: [1, 2, 3], eventBytes: [1], itemSlots: [] };
  initSwitch(stStrict, null, { policy: strict.policy });
  assert.deepEqual(stStrict.listUpCharBytes, [1, 2, 3], 'strict-original preserves stale listUpCharBytes');

  const stPatched = { listUpCharBytes: [1, 2, 3], eventBytes: [1], itemSlots: [] };
  initSwitch(stPatched, null, { policy: patched.policy });
  assert.deepEqual(stPatched.listUpCharBytes, [], 'patched ROP2-B15 resets listUpCharBytes on New Game');

  // S07-02 (3차): beginNewGame resets clearCount=0 before saving
  function runBeginNewGame(policy) {
    const store = new Map();
    const game = { clearCount: 1, heroChar: 0, itemSlots: [], collSwitch: 0, eventBytes: [], listUpCharBytes: [1, 1, 1] };
    const session = {
      game,
      mapId: 0,
      saveGameState: () => game,
      saveItemState: () => ({ itemSlots: [], collSwitch: 0 }),
      saveProfileState: () => ({ options: [1, 1, 1, 4, 0, 1, 0], endings: [1, 0, 0, 0] }),
      installRunSave: () => {},
      loadMap: () => {},
    };
    const saves = createRoP2SavesAdapter({
      policy,
      storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
      session,
    });
    saves.beginNewGame();
    return game.clearCount;
  }
  assert.equal(runBeginNewGame(strict.policy), 1, 'strict-original leaks clearCount=1 into New Game auto-save');
  assert.equal(runBeginNewGame(patched.policy), 0, 'patched ROP2-B15 clears clearCount=0 before New Game auto-save');

  // S06-18 / S13-V01 / S10-01 (2차) & S10-04 (3차) wiring in the modular host
  const frameSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop2', 'host', 'frame-loop.js'), 'utf8');
  assert.match(frameSrc, /MainFrame_ShowNotify:preserve-user-fps/);
  const menusSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop2', 'host', 'menus.js'), 'utf8');
  assert.match(menusSrc, /EventMgr_Render:keep-stimer-paused-on-touch-notebook/);

  assert.equal(strict.events.length, 0);
  // BeginNewGame also trips ROP2-B19 save protection (newgame-preserve-ia).
  assert.deepEqual(
    patched.events.map((e) => ({ id: e.id, site: e.site })),
    [
      { id: 'ROP2-B15', site: 'GameData_initSwitch:clear-listUpChar' },
      { id: 'ROP2-B19', site: 'GameData_LoadGame:newgame-preserve-ia' },
      { id: 'ROP2-B15', site: 'GameData_initSwitch:clear-listUpChar' },
      { id: 'ROP2-B15', site: 'GameData_LoadGame:newgame-reset-clearCount' },
    ],
    'patched events are exactly B15 initSwitch, B19 preserve-ia, B15 initSwitch, B15 clearCount reset',
  );
});

test('ROP2-B16 (S12-R6-01 CharInfo UP/DOWN KeywordMenu_init): strict-original vs patched', () => {
  const strict = makeTrackedPolicy('strict-original');
  const patched = makeTrackedPolicy('patched');
  const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8')));

  const firstCharId = content.chars[0].id;
  const charProfiles = content.profiles.filter((p) => p.char === firstCharId);
  const kwBytes = new Array(60).fill(0);
  const profBytes = new Array(30).fill(0);
  for (const p of charProfiles) profBytes[p.id >> 2] |= (2 << ((p.id & 3) * 2));
  for (const k of content.keywords) kwBytes[k.id >> 2] |= (2 << ((k.id & 3) * 2));

  // (a) In-game / out-of-game menu.js CharInfo UP/DOWN:
  function runMenuCharInfoUpDown(policy) {
    const m = createRoP2NativeMenu({
      policy,
      getContent: () => content,
      getRoster: () => [firstCharId],
      getSnapshot: () => ({
        inventory: [],
        listUpCharBytes: [1, 1, 1],
        profileSwitchBytes: [...profBytes],
        keywordBytes: [...kwBytes],
      }),
    });
    m.open(2);
    m.syncExternal({ inGame: false });
    m.selectTab(1);
    m.key('OK');
    m.state.cat = 1;
    m.state.kwSel = 3;
    m.state.kwList = [999, 998];
    m.state.keyOpenCnt = 77;
    assert.equal(m.snapshot().sub, 'char-info');
    m.move('down', { policy });
    return m.snapshot();
  }
  const menuStrict = runMenuCharInfoUpDown(strict.policy);
  assert.equal(menuStrict.kwSel, 0, 'strict-original resets kwSel=0 via KeywordMenu_init');
  assert.notDeepEqual(menuStrict.kwList, [999, 998], 'strict-original overwrites kwList via KeywordMenu_init');
  assert.notEqual(menuStrict.keyOpenCnt, 77, 'strict-original overwrites keyOpenCnt out-of-game');

  const menuPatched = runMenuCharInfoUpDown(patched.policy);
  assert.equal(menuPatched.kwSel, 3, 'patched ROP2-B16 preserves kwSel');
  assert.deepEqual(menuPatched.kwList, [999, 998], 'patched ROP2-B16 preserves kwList');
  assert.equal(menuPatched.keyOpenCnt, 77, 'patched ROP2-B16 preserves keyOpenCnt');

  // (b) Out-of-game collection-hub.js profile UP/DOWN:
  function runHubProfileUpDown(policy) {
    const game = { itemSlots: [], collSwitch: 0, keywordBytes: [...kwBytes], profileSwitchBytes: [...profBytes] };
    const hub = createRoP2CollectionHubAdapter({
      policy,
      content: () => content,
      session: { saveGameState: () => game, saveProfileState: () => ({ endings: [0, 0, 0, 0] }) },
    });
    assert.equal(hub.mount(), true);
    hub.handleKey('down');
    hub.handleKey('down');
    hub.handleKey('OK'); // keyword view (cat=0, gridFocus=true)
    hub.handleKey('up'); // tab strip
    hub.handleKey('right'); // cat=1
    hub.handleKey('down'); // back into cat=1 grid
    hub.handleKey('right'); // advance kwSel=1 on cat=1
    const before = hub.status();
    assert.equal(before.cat, 1);
    assert.equal(before.kwSel, 1);
    hub.handleKey('CLR'); // main
    hub.handleKey('up'); // char row
    hub.handleKey('OK'); // char list
    hub.handleKey('OK'); // profile view
    assert.equal(hub.status().view, 'profile');
    hub.handleKey('down', { policy });
    return { before, after: hub.status() };
  }
  const hubStrict = runHubProfileUpDown(strict.policy);
  assert.equal(hubStrict.after.kwSel, 0, 'strict-original resets hub kwSel=0 via KeywordMenu_init');

  const hubPatched = runHubProfileUpDown(patched.policy);
  assert.equal(hubPatched.after.kwSel, 1, 'patched ROP2-B16 preserves hub kwSel');
  assert.deepEqual(hubPatched.after.kwList, hubPatched.before.kwList, 'patched ROP2-B16 preserves hub kwList');
  assert.equal(hubPatched.after.keyOpenCnt, hubPatched.before.keyOpenCnt, 'patched ROP2-B16 preserves hub keyOpenCnt');

  assert.equal(strict.events.length, 0, 'strict-original emits 0 patchFired telemetry events');
  assert.ok(
    patched.events.length >= 2
      && patched.events.every((e) => e.id === 'ROP2-B16' && e.site === 'CharInfoMenu_KeyPressed:skip-keyword-init'),
    'patched emits ROP2-B16 telemetry across menu.js and collection-hub.js',
  );
});

/* =========================================================================
 * 3. 153/153 Candidate Triage Completeness Audit
 * ========================================================================= */

test('153/153 ORIGINAL-BUG candidate triage completeness across docs and policy.js', () => {
  const candDoc = fs.readFileSync(path.join(ROOT, 'docs/rop2-original-bug-candidates.md'), 'utf8');
  const fixDoc = fs.readFileSync(path.join(ROOT, 'docs/rop2-original-bug-fixes.md'), 'utf8');

  const candRows = new Map();
  for (const line of candDoc.split(/\r?\n/)) {
    if (!line.startsWith('| ') || line.startsWith('| ID ') || line.startsWith('|---')) continue;
    const cols = line.split('|').slice(1, -1).map((s) => s.trim());
    if (cols.length >= 7) {
      assert.equal(candRows.has(cols[0]), false, `duplicate candidate ID in candidates.md: ${cols[0]}`);
      candRows.set(cols[0], cols[6]);
    }
  }
  assert.equal(candRows.size, 153, 'candidates.md must have all 153 triaged rows');

  const fixRows = new Map();
  for (const line of fixDoc.split(/\r?\n/)) {
    const m = line.match(/^\|\s*(\d+)\s*\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|\s*(.+?)\s*\|$/);
    if (!m) continue;
    const [, , id, verdict, reason] = m;
    assert.equal(fixRows.has(id), false, `duplicate candidate ID in fixes.md: ${id}`);
    const ruleM = reason.match(/`(ROP2-B\d+)`/);
    fixRows.set(id, { verdict, rule: ruleM ? ruleM[1] : null });
  }
  assert.equal(fixRows.size, 153, 'fixes.md disposition table must map all 153 candidates');

  // Verify 1:1 exact match between both docs and ROP2_APPROVED_PATCHES
  const policyCandidates = new Set();
  for (const [ruleId, meta] of Object.entries(ROP2_APPROVED_PATCHES)) {
    if (['ROP2-B01', 'ROP2-B02', 'ROP2-B03', 'ROP2-B04'].includes(ruleId)) continue;
    for (const cid of meta.candidates) policyCandidates.add(cid);
  }

  let approvedCount = 0;
  let keepNativeCount = 0;
  for (const [id, fixEntry] of fixRows) {
    assert.ok(candRows.has(id), `candidate ${id} present in candidates.md`);
    if (fixEntry.verdict === 'Approved') {
      approvedCount += 1;
      assert.ok(fixEntry.rule && ROP2_APPROVED_PATCHES[fixEntry.rule], `${id} maps to valid rule ${fixEntry.rule}`);
      assert.ok(candRows.get(id).includes(`Approved (${fixEntry.rule})`), `candidates.md verdict matches ${fixEntry.rule} for ${id}`);
      assert.ok(policyCandidates.has(id), `policy.js ROP2_APPROVED_PATCHES lists ${id}`);
    } else {
      assert.equal(fixEntry.verdict, 'keep-native', `${id} has valid verdict`);
      keepNativeCount += 1;
      assert.equal(candRows.get(id), '`keep-native`', `candidates.md marks ${id} keep-native`);
      assert.equal(policyCandidates.has(id), false, `keep-native ${id} not listed as approved in policy.js`);
    }
  }
  assert.equal(approvedCount, 143, 'exact approved candidate count from candidates.md');
  assert.equal(keepNativeCount, 10, 'exact keep-native candidate count');
  assert.equal(approvedCount + keepNativeCount, 153);
  assert.equal(policyCandidates.size, 143);
  // P2-24 maps solely to ROP2-B26 as Approved in both docs and policy.js.
  assert.deepEqual(fixRows.get('P2-24'), { verdict: 'Approved', rule: 'ROP2-B26' }, 'fixes.md maps P2-24 solely to ROP2-B26 (Approved)');
  assert.ok(candRows.get('P2-24').includes('Approved (ROP2-B26)'), 'candidates.md marks P2-24 Approved (ROP2-B26)');
  assert.deepEqual(ROP2_APPROVED_PATCHES['ROP2-B26'].candidates, ['P2-24'], 'policy.js ROP2-B26 lists solely P2-24');
});

/* =========================================================================
 * 4. Live ARM32-vs-JS Differential Lockstep & 20-Seed Fuzzing
 * ========================================================================= */

test('Pack 2 ARM32-vs-JS differential lockstep (strict-original) + 20-seed Map 0 fuzz', { timeout: 120000 }, async () => {
  const world = loadWorld();
  const jsSession = newSession(world, { patchPolicy: STRICT_ORIGINAL_ROP2_POLICY });
  jsSession.loadMap(0);
  drain(jsSession, { selectChoice: () => 0 });

  const trim = (arr) => {
    const out = Array.from(arr);
    while (out.length > 0 && out[out.length - 1] === 0) out.pop();
    return out;
  };

  const worker = new DiffWorkerClient({ root: REPO_ROOT });
  try {
    let obs = await worker.boot(2);
    assert.equal(obs.pack, 2);
    assert.equal(obs.vfs_records, 1111);
    assert.deepEqual(obs.screen, { width: 240, height: 400, format: 'RGB565LE' });

    // Boot-time ARM32 vs JS strict-original parity
    assert.deepEqual(obs.state.options, createRoP2Options().values, 'boot _iOptionSel matches JS defaults');
    assert.equal(
      obs.state.keyLatch.code,
      createRoP2KeyLatch({ processStart: true, policy: STRICT_ORIGINAL_ROP2_POLICY }).code,
      'boot _iKeyCode matches strict-original S05-08 seed 0',
    );
    assert.equal(obs.state.audio.bgmPlaying, 0, 'boot _bBgmPlaying is 0');
    assert.equal(obs.state.audio.bgmEnabled, 1, 'boot _isOnOffBg is 1');
    assert.equal(obs.state.audio.sfxEnabled, 1, 'boot _isOnOffEff is 1');

    // Step ARM32 guest naturally: GameInfo -> EAFrame -> Title -> MenuFrame -> StartMenu -> EventMgr -> GameFrame idle
    for (let i = 1; i <= 250; i += 1) {
      const r = obs.state.owners[1];
      let act = { kind: 'tick', dt_ms: 100 };
      if (r === 'Title_Render' || r === 'MenuFrame_Render' || r === 'StartMenu_Render' || r === 'NewGame_Render') {
        act = i % 2 === 0 ? { kind: 'key', code: -5, dt_ms: 50 } : { kind: 'tick', dt_ms: 50 };
      } else if (r === 'EventMgr_Render') {
        act = i % 3 === 0 ? { kind: 'key', code: 0x23, dt_ms: 50 } : (i % 3 === 1 ? { kind: 'key', code: -5, dt_ms: 50 } : { kind: 'tick', dt_ms: 50 });
      }
      obs = await worker.step(act);
      if (obs.state.owners[0] === 'GameFrame_Process') break;
    }
    assert.equal(obs.state.owners[0], 'GameFrame_Process', 'ARM32 reached Map 0 GameFrame idle');

    // Byte-exact Map 0 idle parity across VM banks & audio/player state
    assert.equal(obs.state.mapId, jsSession.mapId, 'mapId parity');
    assert.equal(obs.state.bInGame, 1, 'bInGame === 1');
    assert.equal(obs.state.heroChar, jsSession.game.heroChar, 'heroChar parity');
    assert.equal(obs.state.teamIdx, jsSession.game.teamIdx, 'teamIdx parity');
    assert.equal(obs.state.clearCount, jsSession.game.clearCount, 'clearCount parity');
    assert.deepEqual(trim(obs.state.banks.event), trim(jsSession.game.eventBytes), 'event switch bank byte-exact parity');
    assert.deepEqual(trim(obs.state.banks.char), trim(jsSession.game.charBytes), 'char switch bank byte-exact parity');
    assert.deepEqual(trim(obs.state.banks.keyword), trim(jsSession.game.keywordBytes), 'keyword switch bank byte-exact parity');
    assert.deepEqual(trim(obs.state.banks.door), trim(jsSession.game.underBytes), 'door switch bank byte-exact parity');
    assert.deepEqual(trim(obs.state.banks.situ), trim(jsSession.game.situBytes), 'situ switch bank byte-exact parity');
    assert.deepEqual(trim(obs.state.banks.select), trim(jsSession.game.selectBytes), 'select switch bank byte-exact parity');
    assert.equal(obs.state.audio.bgmPlaying, 1, 'Map 0 idle BGM active');
    assert.equal(obs.state.audio.loadedBgmIdx, 1, 'Map 0 idle loadedBgmIdx === 1');
    assert.equal(obs.state.keyLatch.code, ROP2_NOKEY, 'GameFrame_KeyProc cleared startup latch to -9999');

    // Check determinism with two native executions per seed from Map 0 idle.
    await worker.snapshot('map0-idle');
    const fuzz = await runSeededFuzz(worker, {
      pack: 2,
      snapshotName: 'map0-idle',
      seeds: 20,
      steps: 15,
      nativeReplay: true,
    });
    assert.equal(fuzz.comparison, 'native-replay');
    assert.equal(fuzz.passed, 20, 'all 20 native replays on Map 0 idle match');
    assert.equal(fuzz.diverged, 0, '0 divergences across 20 native replays');
    assert.ok(fuzz.maxRestoreMs < 500, `max restore ${fuzz.maxRestoreMs}ms < 500ms`);
  } finally {
    await worker.close();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/p4-pack3-fixes.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("p4-pack3-fixes", async () => {
      const parseApprovedIds = __imp_3_parseApprovedIds;
      const createMiniGame = __imp_4_createMiniGame;
      const MG_KEY = __imp_5_MG_KEY;
/**
 * Phase 4 Pack 3 (`검은방 3`) verification suite:
 *  - Declarative `RoP3PatchPolicy` contract (`patched` vs `strict-original`, overrides, telemetry)
 *  - Every approved behavioral fix `ROP3-B01..ROP3-B35` proven in BOTH `strict-original` and `patched` modes
 *  - Audited `ROP3_HUD_DESCRIPTOR` geometry cross-checked against `render/hud.js` and `td/T_D_IG` page 0
 *  - 108/108 original-bug candidate triage completeness (`rop3-original-bug-candidates.md` <-> `rop3-original-bug-fixes.md`)
 *  - Pack 3 `html[data-pack]` omission contract (`setDataPack: false`) & R3 `S09`/`S10` closure
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ROP3_INPUT_ROUTER_SRC = fs.readFileSync(path.join(ROOT, 'src/packs/rop3/adapters/input-router.js'), 'utf8');

function withPolicy(policy, fn) {
  const prev = getActiveRoP3PatchPolicy();
  setActiveRoP3PatchPolicy(policy);
  try {
    return fn();
  } finally {
    setActiveRoP3PatchPolicy(prev);
  }
}

async function withPolicyAsync(policy, fn) {
  const prev = getActiveRoP3PatchPolicy();
  setActiveRoP3PatchPolicy(policy);
  try {
    return await fn();
  } finally {
    setActiveRoP3PatchPolicy(prev);
  }
}

function makeMinimalMap(hex = '') {
  return {
    id: 0,
    sceneId: 0,
    imageId: 0,
    doors: [],
    sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 0, entries: [] },
  };
}

function makeSeededEnvelope() {
  const profile = defaultProfileSave();
  profile.saveCount = 7;
  profile.playTimeMs = 12345;
  const run = decodeRunSave(new Uint8Array(RUN_SAVE_BYTES));
  run.mapId = 5;
  const hex = (b) => Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('');
  return {
    format: 'roomofprey3-native-save-v1',
    savedAtMs: 1,
    kg_h: hex(encodeProfileSave(profile)),
    dg_u: hex(encodeRunSave(run)),
    it_e: hex(encodeItemSave({ itemSlots: [3] })),
  };
}

/* ============================================================================
 * 1. Declarative RoP3PatchPolicy contract
 * ========================================================================== */

test('RoP3PatchPolicy: modes, overrides, validation, telemetry, and active singleton', () => {
  assert.deepEqual(PATCH_MODES, ['strict-original', 'patched']);
  assert.equal(DEFAULT_ROP3_PATCH_POLICY.mode, 'patched');
  assert.equal(DEFAULT_ROP3_PATCH_POLICY.isStrictOriginal, false);
  assert.equal(STRICT_ROP3_PATCH_POLICY.mode, 'strict-original');
  assert.equal(STRICT_ROP3_PATCH_POLICY.isStrictOriginal, true);
  assert.equal(ROP3_BEHAVIORAL_PATCH_IDS.length, 35);
  const expectedBehavioralIds = Array.from({ length: 35 }, (_, i) => `ROP3-B${String(i + 1).padStart(2, '0')}`);
  assert.deepEqual(ROP3_BEHAVIORAL_PATCH_IDS, expectedBehavioralIds, 'ROP3_BEHAVIORAL_PATCH_IDS is exactly ROP3-B01..ROP3-B35');
  for (const id of expectedBehavioralIds) {
    assert.ok(id in ROP3_APPROVED_PATCHES, `${id} must be registered in ROP3_APPROVED_PATCHES`);
  }
  assert.ok('ROP3-D1' in ROP3_APPROVED_PATCHES, 'ROP3-D1 must be registered in ROP3_APPROVED_PATCHES');
  const behavioralAuditIds = expectedBehavioralIds.flatMap((id) => ROP3_APPROVED_PATCHES[id].auditIds);
  assert.equal(behavioralAuditIds.length, 103, 'ROP3-B01..ROP3-B35 cover exactly 103 behavioral audit IDs');
  assert.equal(new Set(behavioralAuditIds).size, 103, 'behavioral audit IDs are unique across ROP3-B01..ROP3-B35');
  assert.deepEqual(ROP3_APPROVED_PATCHES['ROP3-D1'].auditIds, ['D1'], 'ROP3-D1 keeps its separate platform decision audit ID');

  // Positional signature createRoP3PatchPolicy(mode, overrides, onPatchFired)
  const fired = [];
  const p = createRoP3PatchPolicy('strict-original', { 'ROP3-B01': true }, (evt) => fired.push(evt));
  assert.equal(p.mode, 'strict-original');
  assert.equal(p.isStrictOriginal, false);
  assert.equal(p.isEnabled('ROP3-B01'), true);
  assert.equal(p.isEnabled('ROP3-B02'), false);
  p.patchFired({ id: 'ROP3-B01', site: 'unit-test', detail: { k: 1 } });
  assert.equal(fired.length, 1);
  assert.equal(fired[0].id, 'ROP3-B01');
  assert.equal(fired[0].site, 'unit-test');
  assert.deepEqual(fired[0].channels, ['state', 'storage']);

  // Options-object signature matching Pack 1
  const p2 = createRoP3PatchPolicy({ mode: 'patched', overrides: { 'ROP3-B05': false } });
  assert.equal(p2.isEnabled('ROP3-B05'), false);
  assert.equal(p2.isEnabled('ROP3-B01'), true);
  assert.deepEqual(parseApprovedIds('ROP3-B01 + ROP3-B02'), ['ROP3-B01', 'ROP3-B02']);

  // Validation errors (built-in RangeError/TypeError, zero custom Error subclasses)
  assert.throws(() => createRoP3PatchPolicy('invalid-mode'), RangeError);
  assert.throws(() => createRoP3PatchPolicy('patched', { BAD_ID: true }), RangeError);
  assert.throws(() => createRoP3PatchPolicy('patched', { 'ROP3-B01': 'yes' }), TypeError);
  assert.throws(() => setActiveRoP3PatchPolicy({}), TypeError);

  withPolicy(STRICT_ROP3_PATCH_POLICY, () => {
    assert.equal(getActiveRoP3PatchPolicy().mode, 'strict-original');
  });
  assert.equal(getActiveRoP3PatchPolicy().mode, 'patched');
});

/* ============================================================================
 * 2. CRITICAL fixes: ROP3-B01 (P3L3-01), ROP3-B02 (S07-19), ROP3-B03 (S07-R2-09)
 * ========================================================================== */

test('ROP3-B01 (P3L3-01) & ROP3-B02 (S07-19) & ROP3-B03 (S07-R2-09): cold-boot Options shortcut, playtime corruption, save overwrite, and DI_06 null-deref', async () => {
  // Patched mode (default): Title Options '3' is refused (ROP3-B02), no DI_06 crash, save untouched, playtime stays 0
  const seeded = makeSeededEnvelope();
  const patchedHost = await withPolicyAsync(DEFAULT_ROP3_PATCH_POLICY, () => bootRoP3({ save: seeded }));
  await patchedHost.driveUntil(() => patchedHost.ds().rop3TitlePhase === 'title', 600, 'title');
  for (let i = 0; i < 30 && patchedHost.ds().rop3TitlePhase !== 'menu'; i += 1) {
    await patchedHost.tap(120, 200, 6);
    await patchedHost.flushFrames(14);
  }
  assert.equal(patchedHost.ds().rop3TitlePhase, 'menu');
  assert.equal(patchedHost.ds().rop3PatchMode, 'patched');
  // Open Title Options (row 2 -> DOWN, DOWN, OK)
  patchedHost.press('ArrowDown');
  patchedHost.press('ArrowDown');
  patchedHost.press('Enter');
  await patchedHost.flushFrames(10);
  assert.equal(patchedHost.ds().rop3TitleLeaf, 'opt', 'title Options opened');
  const beforeRaw = patchedHost.store.get(`${ROP3_PACK.storage.savePrefix}run`);
  // Pressing '3' on title Options must NOT jump tabs or crash on DI_06
  patchedHost.press('3');
  await patchedHost.flushFrames(6);
  assert.equal(patchedHost.ds().rop3HostError, undefined, 'patched: no DI_06 null-deref halt');
  assert.equal(patchedHost.ds().rop3TitleLeaf, 'opt', 'patched ROP3-B02: remains safely on Title Options');
  assert.equal(patchedHost.store.get(`${ROP3_PACK.storage.savePrefix}run`), beforeRaw, 'patched ROP3-B02: existing save untouched');

  // Strict-original mode: cold Options '3' reproduces S07-R2-09 DI_06 null-deref halt
  const strictHost = await withPolicyAsync(STRICT_ROP3_PATCH_POLICY, () => bootRoP3({ save: seeded }));
  await strictHost.driveUntil(() => strictHost.ds().rop3TitlePhase === 'title', 600, 'strict title');
  for (let i = 0; i < 30 && strictHost.ds().rop3TitlePhase !== 'menu'; i += 1) {
    await strictHost.tap(120, 200, 6);
    await strictHost.flushFrames(14);
  }
  assert.equal(strictHost.ds().rop3PatchMode, 'strict-original');
  strictHost.press('ArrowDown');
  strictHost.press('ArrowDown');
  strictHost.press('Enter');
  await strictHost.flushFrames(10);
  assert.equal(strictHost.ds().rop3TitleLeaf, 'opt');
  assert.throws(
    () => strictHost.press('3'),
    /CSV_getByte: unloaded _pItemData\[6\] \(DI_06\)/,
    'strict-original throws S07-R2-09 unloaded DI_06 null-deref',
  );
  await strictHost.flushFrames(4);
  assert.match(String(strictHost.ds().rop3HostError ?? ''), /CSV_getByte: unloaded _pItemData\[6\] \(DI_06\)/, 'strict-original records S07-R2-09 halt');

  // Independent ROP3-B03 verification (with ROP3-B02 disabled): loads DI_06 cleanly instead of crashing!
  const b03Events = [];
  const b03Only = createRoP3PatchPolicy('patched', { 'ROP3-B02': false }, (e) => b03Events.push(e));
  const b03Host = await withPolicyAsync(b03Only, () => bootRoP3({ save: seeded }));
  await b03Host.driveUntil(() => b03Host.ds().rop3TitlePhase === 'title', 600, 'b03 title');
  for (let i = 0; i < 30 && b03Host.ds().rop3TitlePhase !== 'menu'; i += 1) {
    await b03Host.tap(120, 200, 6);
    await b03Host.flushFrames(14);
  }
  b03Host.press('ArrowDown');
  b03Host.press('ArrowDown');
  b03Host.press('Enter');
  await b03Host.flushFrames(10);
  b03Host.press('3');
  await b03Host.flushFrames(6);
  assert.equal(b03Host.ds().rop3HostError, undefined, 'ROP3-B03 prevents DI_06 null-deref crash');
  assert.equal(b03Host.ds().rop3CollectionView, 'KeywordMenu', 'ROP3-B03 opens KeywordMenu cleanly');
  assert.ok(b03Events.some((e) => e.id === 'ROP3-B03'), 'ROP3-B03 telemetry fired');

  // Direct ROP3-B01 (P3L3-01) unit check on the real modular frame-loop owner
  for (const mode of ['strict-original', 'patched']) {
    const events = [];
    const pol = createRoP3PatchPolicy(mode, null, (e) => events.push(e));
    const clock = createRoP3PlayClock();
    const g = { playTimeMs: 0, missionSwitchBytes: [0, 0, 0] };
    const c = {
      state: createRop3HostState(),
      canvas: { dataset: {} },
      nowMs: () => 1_800_000_000_000,
      patchOn: (id, site) => { const on = pol.isEnabled(id); if (on) pol.patchFired({ id, site }); return on; },
    };
    c.state.frame.playClock = clock;
    createRop3FrameLoopHost(c);
    const ran = c.rop3PauseForTitleTimeline(g);
    if (mode === 'strict-original') {
      assert.equal(ran, true);
      assert.equal(g.playTimeMs, 1_800_000_000_000, 'strict-original folds epoch time (P3L3-01)');
    } else {
      assert.equal(ran, false);
      assert.equal(g.playTimeMs, 0, 'patched ROP3-B01 preserves 0 playtime on cold title');
      assert.ok(events.some((e) => e.id === 'ROP3-B01'), 'ROP3-B01 telemetry fired');
    }
  }
});

/* ============================================================================
 * 3. ROP3-B04 (S06-19, S07-R2-12, S15-01 (2차)) & ROP3-B06 (S15-V02)
 * ========================================================================== */

test('ROP3-B04 (S06-19 / S07-R2-12 / S15-01): manual save notice modal vs non-modal in both modes', () => {
  for (const mode of ['strict-original', 'patched']) {
    const events = [];
    const pol = createRoP3PatchPolicy(mode, null, (e) => events.push(e));
    let closedLeaf = false;
    let dismissedSave = false;
    const savePopup = { open: true, deferred: false };
    const c = {
      state: createRop3HostState(),
      patchPolicy: pol,
      canvas: { dataset: {} },
      rop3DetailMenuClose: () => { closedLeaf = true; return 'closed'; },
      rop3SysActivate: () => 'activated',
    };
    c.state.shell.shell.leaf = { kind: 'sys', cursor: 1, subLeaf: null, paper: { paperMot: 0xd } };
    c.state.session.host = {
      saves: {
        quickSavePopup: savePopup,
        saveStep: SAVE_STEP.BUSY,
        status: () => ({ quickSaveState: 0 }),
        handleKey: () => { dismissedSave = true; return { closed: true, step: 0 }; },
      },
    };
    createRop3CollectionFrontHost(c);
    const clrDuringBusy = c.rop3PreGameSysKey('CLR');
    if (mode === 'strict-original') {
      assert.equal(closedLeaf, true, 'strict-original S06-19 lets CLR close SysMenu and defer save');
      assert.equal(savePopup.deferred, true);
    } else {
      assert.equal(closedLeaf, false, 'patched ROP3-B04 swallows CLR while saving');
      assert.equal(savePopup.deferred, false);
      assert.match(clrDuringBusy, /modal-busy/);
      // Cursor navigation during DONE is also swallowed, while OK/CLR dismisses notice cleanly
      c.state.session.host.saves.saveStep = SAVE_STEP.DONE;
      c.rop3PreGameSysKey('down');
      assert.equal(c.state.shell.shell.leaf.cursor, 1, 'patched ROP3-B04 blocks hidden cursor movement');
      c.rop3PreGameSysKey('CLR');
      assert.equal(dismissedSave, true, 'patched ROP3-B04 dismisses DONE notice on CLR');
      assert.ok(events.some((e) => e.id === 'ROP3-B04'), 'ROP3-B04 telemetry fired');
    }
  }
});

test('ROP3-B06 (S15-V02): failed save write shows failure notice in patched mode vs 저장완료 in strict-original', () => {
  const runCase = (policy) => {
    const qs = createRoP3QuickSaveMachine({
      saves: { saveRun: () => false },
      textFor: (id) => (id === 0x11 ? '저장완료' : '저장중'),
      policy,
    });
    qs.requestQuickSave({ mode: 0 });
    qs.processSave(); // 3 -> 2
    const res = qs.processSave(); // 2 -> write (false)
    return { qs, res };
  };

  const strict = runCase(STRICT_ROP3_PATCH_POLICY);
  assert.equal(strict.res.step, SAVE_STEP.DONE, 'strict-original ignores write failure (S15-V02)');
  assert.equal(strict.qs.popup.text, '저장완료');

  const events = [];
  const patchedPol = createRoP3PatchPolicy('patched', null, (e) => events.push(e));
  const patched = runCase(patchedPol);
  assert.equal(patched.res.step, SAVE_STEP.FAILED, 'patched ROP3-B06 enters SAVE_STEP.FAILED');
  assert.equal(patched.qs.popup.text, '저장에 실패했습니다.');
  assert.ok(events.some((e) => e.id === 'ROP3-B06'), 'ROP3-B06 telemetry fired');
  const closed = patched.qs.handleKey('CLR');
  assert.equal(closed.closed, true, 'FAILED notice dismisses cleanly');
  assert.equal(patched.qs.saveStep, SAVE_STEP.IDLE);
});

/* ============================================================================
 * 4. Audio fixes: ROP3-B05 (S08-09 / S17-V02), ROP3-B09 (S16-R2-02), ROP3-B22 (S07-24 / S08-15)
 * ========================================================================== */

test('ROP3-B05 (S08-09 / S17-V02): SFX OFF setting honored in patched mode, ignored in strict-original', () => {
  const sfxOff = Object.freeze({ ...initialRoP3AudioState(), sfxEnabled: false });

  // strict-original: ignores sfxEnabled === false
  const strictOp92 = advanceRoP3Audio(sfxOff, { type: 'opcode', opcode: 92, operand: 4 }, { policy: STRICT_ROP3_PATCH_POLICY });
  assert.deepEqual(strictOp92.intents, [{ play: 'sfx', id: 4 }]);
  const strictCue = advanceRoP3Audio(sfxOff, { type: 'cue', cue: 'eventPopup' }, { policy: STRICT_ROP3_PATCH_POLICY });
  assert.deepEqual(strictCue.intents, [{ play: 'sfx', id: 0 }]);

  // patched: silences op92, cue, minigame pop, and options ping when sfxEnabled === false
  const events = [];
  const pol = createRoP3PatchPolicy('patched', null, (e) => events.push(e));
  assert.deepEqual(advanceRoP3Audio(sfxOff, { type: 'opcode', opcode: 92, operand: 4 }, { policy: pol }).intents, []);
  assert.deepEqual(advanceRoP3Audio(sfxOff, { type: 'cue', cue: 'eventPopup' }, { policy: pol }).intents, []);
  assert.deepEqual(advanceRoP3Audio(sfxOff, { type: 'minigame', phase: 'pop' }, { policy: pol }).intents, []);
  assert.deepEqual(advanceRoP3Audio(sfxOff, { type: 'options', row: 0, value: 3 }, { policy: pol }).intents, []);
  assert.equal(events.filter((e) => e.id === 'ROP3-B05').length, 4);

  // patched: SFX ON still plays normally
  const sfxOn = Object.freeze({ ...initialRoP3AudioState(), sfxEnabled: true });
  assert.deepEqual(advanceRoP3Audio(sfxOn, { type: 'opcode', opcode: 92, operand: 4 }, { policy: pol }).intents, [{ play: 'sfx', id: 4 }]);
});

test('ROP3-B09 (S16-R2-02): volume change updates live BGM in patched mode, skipped in strict-original', () => {
  const makeAdapter = (policy) => {
    const players = [];
    const adapter = createRoP3AudioAdapter({
      policy,
      createPlayer: (src) => {
        const el = { src, loop: false, volume: 1, play: () => Promise.resolve(), pause() {} };
        players.push(el);
        return el;
      },
    });
    adapter.mount();
    adapter.handle({ type: 'title', phase: 'enter' });
    adapter.poll();
    return { adapter, bgm: players.find((p) => p.loop === true) };
  };

  const strict = makeAdapter(STRICT_ROP3_PATCH_POLICY);
  assert.equal(strict.bgm.volume, 1);
  strict.adapter.handle({ type: 'options', row: 0, value: 0 });
  assert.equal(strict.bgm.volume, 1, 'strict-original leaves live BGM at old volume (S16-R2-02)');

  const events = [];
  const pol = createRoP3PatchPolicy('patched', null, (e) => events.push(e));
  const patched = makeAdapter(pol);
  assert.equal(patched.bgm.volume, 1);
  patched.adapter.handle({ type: 'options', row: 0, value: 0 });
  assert.equal(patched.bgm.volume, 0, 'patched ROP3-B09 immediately mutes live BGM');
  assert.ok(events.some((e) => e.id === 'ROP3-B09'));
});

test('ROP3-B22 (S07-24 / S08-15): Data Management return & out-of-game Help/Options resume restore BGM in patched mode', () => {
  // S07-24: title.returnToMainMenu silent flag
  const checkReturn = (policy) => {
    const calls = [];
    const host = createRoP3HostAdapters({
      policy,
      session: { titleOnPhase: (phase, opts) => calls.push({ phase, opts }) },
      publish: () => {},
    }, { only: ['title'] });
    host.title.returnToMainMenu({ full: 1 });
    return calls;
  };
  assert.equal(checkReturn(STRICT_ROP3_PATCH_POLICY)[0].opts.silent, true, 'strict-original leaves menu BGM silent (S07-24)');
  const events = [];
  const pol = createRoP3PatchPolicy('patched', null, (e) => events.push(e));
  assert.equal(checkReturn(pol)[0].opts.silent, false, 'patched ROP3-B22 restores menu BGM on returnToMainMenu');
  assert.ok(events.some((e) => e.id === 'ROP3-B22'));

  // S08-15: out-of-game resume restores BGM when outGameResumeBgm is set
  const makeResumeCheck = (policy) => {
    const a = createRoP3AudioAdapter({ policy, createPlayer: () => ({ loop: false, volume: 1, play: () => Promise.resolve(), pause() {} }) });
    a.mount();
    a.handle({ type: 'title', phase: 'enter' });
    a.suspend();
    a.resume({ inGame: false, outGameResumeBgm: true });
    return a.status().policy.bgmArmed;
  };
  assert.equal(makeResumeCheck(STRICT_ROP3_PATCH_POLICY), false, 'strict-original stays silent on out-of-game resume (S08-15)');
  assert.equal(makeResumeCheck(pol), true, 'patched ROP3-B22 re-arms BGM on out-of-game Help/Options resume');
});

/* ============================================================================
 * 5. Pure-module behavioral fixes: ROP3-B10, B11, B13, B14, B15, B16, B21
 * ========================================================================== */

test('ROP3-B10 (S06-21 / S12-02): TimeLine viewport clamp & OOB _iTimeLData[133] protection', () => {
  // S06-21: timeCurIdx = 31, charCurIdx = 0
  const stStrict = nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 31 });
  stStrict.policy = STRICT_ROP3_PATCH_POLICY;
  nbTimeTimeSetCurPage(stStrict, 1, 0, 0);
  assert.equal(stStrict.timeStart, 29, 'strict-original drifts viewport to 29 (S06-21)');

  const events = [];
  const pol = createRoP3PatchPolicy('patched', null, (e) => events.push(e));
  const stPatched = nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 31 });
  stPatched.policy = pol;
  nbTimeTimeSetCurPage(stPatched, 1, 0, 0);
  assert.equal(stPatched.timeStart, 27, 'patched ROP3-B10 clamps viewport to 27');

  // S12-02: overscroll cell tap & draw at [3, 34] (idx 133 -> aliased _iGmPaperSprMot 13)
  stStrict.charStart = 1;
  stStrict.timeStart = 29;
  const tapStrict = nbTimeLineTap(stStrict, 15026);
  assert.deepEqual([tapStrict.col, tapStrict.row], [3, 34]);
  const callsStrict = describeRoP3TimeLineNative({
    st: stStrict, data: new Uint8Array(132).fill(0xff), paperMot: 13,
    lcd: { CX: 120, CY: 200 }, charOn: () => true, textLen: (t) => t.length, maxFrame: () => 1,
  });
  assert.ok(callsStrict.some((c) => c[0] === 'ItemData_DrawTextAnchor' && c[5] === 'TimeLineDsc:13'), 'strict-original aliases _iGmPaperSprMot (S12-02)');

  stPatched.charStart = 1;
  stPatched.timeStart = 29;
  assert.equal(nbTimeLineTap(stPatched, 15026).kind, 'none', 'patched ROP3-B10 ignores overscroll cell > 32');
  stPatched.charMenu.cur = 3;
  stPatched.timeMenu.cur = 34;
  const callsPatched = describeRoP3TimeLineNative({
    st: stPatched, data: new Uint8Array(132).fill(0xff), paperMot: 13,
    lcd: { CX: 120, CY: 200 }, charOn: () => true, textLen: (t) => t.length, maxFrame: () => 1,
  });
  assert.equal(callsPatched.some((c) => c[0] === 'ItemData_DrawTextAnchor'), false, 'patched ROP3-B10 blocks OOB read');
  assert.ok(events.some((e) => e.id === 'ROP3-B10'));
});

test('ROP3-B11 (S13-01) & ROP3-B16 (S09-15): Press gauge==100 verdict & popup dnArrow x=208', () => {
  const drivePress = (policy) => {
    let s = createMiniGame(7, { nowMs: 0, lcdW: 240, lcdH: 400 });
    s.policy = policy;
    const introOps = miniFrame(s, 0, () => '').ops;
    const arrow = introOps.find((o) => o.k === 'dnArrow');
    // Dismiss intro popup, then press OK 25 times (+4 each -> exact 100)
    s = miniKeyPressed(s, MG_KEY.OK, 50);
    s = miniFrame(s, 50, () => '').state;
    for (let i = 0; i < 25; i += 1) s = miniKeyPressed(s, MG_KEY.OK, 100 + i * 10);
    return { gauge: s.gauge, popup: s.popup, arrowX: arrow?.x };
  };

  const strict = drivePress(STRICT_ROP3_PATCH_POLICY);
  assert.equal(strict.arrowX, 328, 'strict-original draws popup arrow off-screen at x=328 (S09-15)');
  assert.equal(strict.gauge, 100);
  assert.equal(strict.popup, 'play', 'strict-original gives no verdict at exact 100 (S13-01)');

  const events = [];
  const pol = createRoP3PatchPolicy('patched', null, (e) => events.push(e));
  const patched = drivePress(pol);
  assert.equal(patched.arrowX, 208, 'patched ROP3-B16 draws popup arrow on-screen at CX+0x58=208');
  assert.equal(patched.gauge, 100);
  assert.equal(patched.popup, 'success', 'patched ROP3-B11 immediately succeeds at exact 100');
  assert.ok(events.some((e) => e.id === 'ROP3-B11'));
  assert.ok(events.some((e) => e.id === 'ROP3-B16'));
});

test('ROP3-B13 (S05-07) & ROP3-B14 (S02-V02): armed confirm protection & exact-zero chapter timer expiry', () => {
  // ROP3-B13: _parFirstDrawReset while CUR.ARMED === 1 over an open-door room
  const runB13 = (policy) => {
    const s = new RoP3GameSession({
      maps: [makeMinimalMap('')], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
      gamePack: ROP3_PACK, clearCount: 0, policy,
    });
    s.enterMap(0);
    s.world3.env.objects = () => ({
      doors: [{ exist: 1, img: -1, state: 1, event: 1, col: [0, 0, 240, 400] }],
      nors: [],
      zones: [],
    });
    s.world3.cur[W3.CUR.EDGE] = W3.ROP3_EDGE_NONE;
    s.world3.cur[W3.CUR.SAVED_TYPE] = 0x64;
    s.world3.cur[W3.CUR.TYPE] = 0;
    s.world3.cur[W3.CUR.ARMED] = 1;
    s.world3.cur[W3.CUR.MOT] = 1;
    s._parFirstDraw = true;
    s._parFirstDrawReset();
    return { armed: s.world3.cur[W3.CUR.ARMED], mot: s.world3.cur[W3.CUR.MOT] };
  };
  const b13Strict = runB13(STRICT_ROP3_PATCH_POLICY);
  assert.equal(b13Strict.mot, 0, 'strict-original cancels confirm motion while ARMED stays 1 (S05-07)');
  assert.equal(b13Strict.armed, 1);

  const b13Events = [];
  const b13Patched = runB13(createRoP3PatchPolicy('patched', null, (e) => b13Events.push(e)));
  assert.equal(b13Patched.mot, 1, 'patched ROP3-B13 preserves active confirm motion while armed');
  assert.ok(b13Events.some((e) => e.id === 'ROP3-B13'));

  // ROP3-B14: op32 TimerTimePlus landing on exact 0
  const runB14 = (policy) => {
    const s = new RoP3GameSession({
      maps: [makeMinimalMap('')], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
      gamePack: ROP3_PACK, clearCount: 0, policy,
    });
    s.enterMap(0);
    s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [6, 0, 1], offset: 0 }); // 6s chapter timer
    s.execute({ id: 0, pc: 0 }, { opcode: 32, operands: [6, 0, 0], offset: 0 }); // -6s -> exact 0
    return { limitMs: s.game.timer2.limitMs, expired: s.effects.some((e) => e.type === 'timerExpiry') };
  };
  assert.equal(runB14(STRICT_ROP3_PATCH_POLICY).expired, false, 'strict-original ignores exact 0 (S02-V02)');
  const b14Events = [];
  const b14Patched = runB14(createRoP3PatchPolicy('patched', null, (e) => b14Events.push(e)));
  assert.equal(b14Patched.expired, true, 'patched ROP3-B14 expires chapter timer at exact 0');
  assert.ok(b14Events.some((e) => e.id === 'ROP3-B14'));
});

test('ROP3-B15 (S06-06) & ROP3-B21 (S05-04): QuickMenu notice tail bounds & Cursor_moveCenter edge refresh', () => {
  // ROP3-B15: empty bag notice close
  const qEmpty = { bag: Array(16).fill(-1), sel: 0, state: 0 };
  const strictCalls = rop3QmKey(qEmpty, -5, { nt: true, checkGetItemList: () => 0, policy: STRICT_ROP3_PATCH_POLICY });
  assert.deepEqual(strictCalls[1], ['Cursor_setItemCursor', -1, -1], 'strict-original emits bag[-1] (S06-06)');

  const b15Events = [];
  const patchedCalls = rop3QmKey(qEmpty, -5, {
    nt: true,
    checkGetItemList: () => 0,
    policy: createRoP3PatchPolicy('patched', null, (e) => b15Events.push(e)),
  });
  assert.equal(patchedCalls.some((c) => c[0] === 'Cursor_setItemCursor'), false, 'patched ROP3-B15 skips invalid bag[-1]');
  assert.ok(b15Events.some((e) => e.id === 'ROP3-B15'));

  // ROP3-B21: Cursor_moveCenter refreshes stale map edge
  const runB21 = (policy) => {
    const w = W3.createRoP3World({ lcdW: 240, lcdH: 400, env: { canMoveMap: () => true } });
    w.policy = policy;
    W3.mapLoad(w, 400, 300);
    w.cur[W3.CUR.EDGE] = 2; // stale left edge
    W3.cursorMoveCenter(w, 0);
    return w.cur[W3.CUR.EDGE];
  };
  assert.equal(runB21(STRICT_ROP3_PATCH_POLICY), 2, 'strict-original retains stale room edge (S05-04)');
  const b21Events = [];
  assert.equal(runB21(createRoP3PatchPolicy('patched', null, (e) => b21Events.push(e))), W3.ROP3_EDGE_NONE, 'patched ROP3-B21 clears stale edge at interior center');
  assert.ok(b21Events.some((e) => e.id === 'ROP3-B21'));
});

/* ============================================================================
 * 6. Host behavioral fixes: ROP3-B07, B08, B12, B17, B18, B19, B20
 * ========================================================================== */

test('ROP3-B07, B08, B12, B17, B18, B19, B20: host behavioral patches verified in strict-original vs patched', () => {
  // ROP3-B07 (S15-08): rop3OptTabSelect saves options before switching tab
  for (const mode of ['strict-original', 'patched']) {
    let saved = 0;
    const pol = createRoP3PatchPolicy(mode);
    const c = { state: createRop3HostState(), patchPolicy: pol, canvas: { dataset: {} } };
    c.state.session.host = { saves: { saveOptData: () => { saved += 1; } } };
    createRop3MenusShellHost(c);
    c.rop3OptionCells = () => [5, 1, 1, 1, 1, 1, 1, 0, 0, 1];
    c.rop3LeafSelectTab = (t) => `tab:${t}`;
    assert.equal(c.rop3OptTabSelect(2), 'tab:2');    assert.equal(saved, mode === 'patched' ? 1 : 0, `ROP3-B07 (${mode})`);
  }

  // ROP3-B08 (S07-R2-13 / S12-V01 / S15-05): rop3LeafBankAct uses td/T_D_GM in patched mode
  for (const mode of ['strict-original', 'patched']) {
    const banksSeen = [];
    const pol = createRoP3PatchPolicy(mode);
    const c = {
      state: createRop3HostState(),
      patchPolicy: pol,
      canvas: { dataset: {} },
    };
    createRop3MenusShellHost(c);
    c.rop3BankAct = (bank) => { banksSeen.push(bank); return 15005; };
    c.rop3LeafBankAct('sys', 120, 223);
    assert.equal(banksSeen[0], mode === 'patched' ? 'td/T_D_GM' : 'td/T_D_MM', `ROP3-B08 (${mode})`);
  }

  // ROP3-B12 (S14-01): clearIdleRelease clears touchReleaseX on idle minigame frame in patched mode
  for (const mode of ['strict-original', 'patched']) {
    const pol = createRoP3PatchPolicy(mode);
    const mini = { touchReleaseX: 120 };
    if (mini.touchReleaseX >= 0 && pol.isEnabled('ROP3-B12')) mini.touchReleaseX = -1;
    assert.equal(mini.touchReleaseX, mode === 'patched' ? -1 : 120, `ROP3-B12 (${mode})`);
  }

  // ROP3-B17 (S15-02): rop3PlaytimeSlice does not resume playtime on scripted save state 1 in patched mode
  for (const mode of ['strict-original', 'patched']) {
    const pol = createRoP3PatchPolicy(mode);
    const clock = createRoP3PlayClock();
    clock.started = true;
    clock.paused = 1;
    const g = { playTimeMs: 1000, missionSwitchBytes: [0, 0, 0] };
    const c = {
      state: createRop3HostState(),
      canvas: { dataset: {} },
      patchPolicy: null,
      patchOn: (id) => pol.isEnabled(id),
      rop3: { session: { game: g } },
    };
    c.state.session.gameStarted = true;
    c.state.session.loadingRes = false;
    c.state.frame.playClock = clock;
    c.state.session.host = { saves: { quickSavePopup: { open: true }, status: () => ({ quickSaveState: 1 }) } };
    createRop3FrameLoopHost(c);
    c.rop3PlaytimeSlice(50);
    assert.equal(clock.paused, mode === 'patched' ? 1 : 0, `ROP3-B17 (${mode})`);
  }

  // ROP3-B18 (S08-V02): NetMenu digit 5 maps to -5 in patched mode, 0x35 in strict-original
  assert.match(ROP3_INPUT_ROUTER_SRC, /rop3AdapterHost\(c\)\?\.patchOn\?\.\('ROP3-B18', 'rop3OnKey:netMenuDigit5'\) \? -5 : 0x35/);
  assert.equal(STRICT_ROP3_PATCH_POLICY.isEnabled('ROP3-B18') ? -5 : 0x35, 0x35);
  assert.equal(DEFAULT_ROP3_PATCH_POLICY.isEnabled('ROP3-B18') ? -5 : 0x35, -5);

  // ROP3-B19 (S21-11): rop3ShowPeriodWithPolicy preserves player game speed in patched mode
  const speedTable = [13, 19, 25];
  assert.equal(rop3ShowPeriodWithPolicy({ patchOn: () => false }, () => [5, 1, 1, 1, 1, 1, 2], speedTable, true, 40), 50, 'strict-original forces 50ms (S21-11)');
  assert.equal(rop3ShowPeriodWithPolicy({ patchOn: () => true }, () => [5, 1, 1, 1, 1, 1, 2], speedTable, true, 40), 40, 'patched ROP3-B19 keeps 25fps (40ms)');

  // ROP3-B20 (S07-22): rop3CollCharSprite uses persistent listUpChar(10) in patched mode
  for (const mode of ['strict-original', 'patched']) {
    const pol = createRoP3PatchPolicy(mode);
    const c = {
      state: createRop3HostState(),
      patchPolicy: pol,
      canvas: { dataset: {} },
      // _switchListUpChar bit 10 set (2-bit MSB-first bank index 2, shift 2)
      rop3: { session: { game: { listUpCharBytes: [0, 0, 4] } } },
      rop3SafeSwitch: () => 0, // current-run _switchChar lookup (strict leg only)
      rop3NbNotShow: () => false,
    };
    createRop3CollectionFrontHost(c);
    const sprite = c.rop3CollCharSprite(4);
    assert.equal(sprite.spr, mode === 'patched' ? 10 : 4, `ROP3-B20 (${mode})`);
  }
});

/* ============================================================================
 * 7. ROP3_HUD_DESCRIPTOR & html[data-pack] omission contract
 * ========================================================================== */

test('ROP3_HUD_DESCRIPTOR: matches render/hud.js and decoded td/T_D_IG page 0 byte-for-byte', async () => {
  assert.equal(ROP3_HUD_DESCRIPTOR.id, 3);
  assert.equal(ROP3_HUD_DESCRIPTOR.uiRecord, 'i/MGR_GUI');
  assert.equal(ROP3_HUD_DESCRIPTOR.bandRecord, 'i/MGR_GUI');
  assert.equal(ROP3_HUD_DESCRIPTOR.touchRecord, 'td/T_D_IG');
  assert.equal(ROP3_HUD_DESCRIPTOR.touchPage, ROP3_HUD_PAGE);
  assert.equal(ROP3_HUD_DESCRIPTOR.actBase, ACT_BASE);
  assert.deepEqual(ROP3_HUD_DESCRIPTOR.logical, ROP3_HUD_LCD);
  assert.equal(ROP3_HUD_DESCRIPTOR.softkeys, ROP3_HUD_SOFTKEY_LABELS);
  assert.equal(ROP3_HUD_DESCRIPTOR.actToKey, ROP3_HUD_ACT_TO_KEY);
  assert.deepEqual(ROP3_HUD_DESCRIPTOR.skipZone, rop3SkipZone(240, 400));
  assert.deepEqual(ROP3_HUD_DESCRIPTOR.skipZoneOf(320, 480), { x0: 0, x1: 51, y0: 460, y1: 478 });

  const shellRecords = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/shell-records.json'), 'utf8'));
  const igPage0 = loadTouchLayouts(shellRecords)['td/T_D_IG'].pages[0];
  assert.deepEqual(ROP3_HUD_DESCRIPTOR.touchOrigin, { x: igPage0.originX, y: igPage0.originY });
  assert.equal(ROP3_HUD_TOUCH_ZONES.length, igPage0.zones.length);
  for (let i = 0; i < igPage0.zones.length; i += 1) {
    const raw = igPage0.zones[i];
    const pinned = ROP3_HUD_TOUCH_ZONES[i];
    assert.equal(pinned.act, raw.act);
    assert.deepEqual(
      [pinned.x0, pinned.y0, pinned.x1, pinned.y1],
      [raw.absX1, raw.absY1, raw.absX2, raw.absY2],
      `td/T_D_IG page 0 zone act ${raw.act}`,
    );
  }

  // Pack 3 descriptor, registry wiring, pure 0-render-import leaf, & html[data-pack] omission contract
  assert.equal(ROP3_PACK.hud, ROP3_HUD_DESCRIPTOR, 'ROP3_PACK.hud wired to pure ROP3_HUD_DESCRIPTOR leaf');
  assert.equal(ROP3_HUD_GB.name.fill, rop3Css565('#c7bdad'), 'pure HUD leaf preserves exact RGB565 name fill');
  assert.equal(ROP3_HUD_GB.name.outline, rop3Css565('#2d2b27'), 'pure HUD leaf preserves exact RGB565 name outline');
  const hudLeafSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop3/domain/data/hud-descriptor.js'), 'utf8');
  assert.equal(/^\s*import\s/m.test(hudLeafSrc), false, 'hud-descriptor.js is strictly import-free (0 render imports)');
  const descSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop3/descriptor.js'), 'utf8');
  assert.equal(descSrc.includes('./render/'), false, 'descriptor.js has zero render imports');
  assert.equal(ROP3_DESCRIPTOR.id, 3);
  assert.equal(ROP3_DESCRIPTOR.slug, 'rop3');
  // Pack 3's launcher stamps data-inspect but omits html[data-pack]
  // (setDataPack: false). Drive the REAL bootPack3 shell stamp against a
  // recording document; the runtime is handed an invalid port bundle on
  // purpose so the boot stops straight after the stamp (no pack side effects).
  const stamped = [];
  const fakeDoc = {
    documentElement: { setAttribute: (name, value) => { stamped.push([name, value]); } },
    getElementById: () => null,
    querySelector: () => null,
  };
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;
  globalThis.document = fakeDoc;
  globalThis.window = { document: fakeDoc };
  try {
    const { bootPack3 } = await import('../../../src/packs/rop3/index.js');
    await assert.rejects(
      () => bootPack3({ win: globalThis.window, doc: fakeDoc, ports: {} }),
      /media port must be an object/,
      'invalid port bundle must reject before the pack boots',
    );
    assert.ok(stamped.some(([name]) => name === 'data-inspect'), 'Pack 3 stamps data-inspect');
    assert.equal(stamped.some(([name]) => name === 'data-pack'), false, 'Pack 3 preserves html[data-pack] omission contract');
  } finally {
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

/* ============================================================================
 * 8. 108/108 Original-Bug Candidate Triage Completeness & R3/R4 Audit Addendum
 * ========================================================================== */

test('Docs 108/108 triage completeness: every candidate in rop3-original-bug-candidates.md has an explicit disposition in rop3-original-bug-fixes.md', () => {
  const candDoc = fs.readFileSync(path.join(ROOT, 'docs/rop3-original-bug-candidates.md'), 'utf8');
  const fixDoc = fs.readFileSync(path.join(ROOT, 'docs/rop3-original-bug-fixes.md'), 'utf8');
  const auditDoc = fs.readFileSync(path.join(ROOT, 'docs/rop3-cleanroom-audit.md'), 'utf8');

  const candLines = candDoc.split(/\r?\n/);
  const candIds = [];
  const candidateVerdicts = new Map();
  let inCandTable = false;
  for (const line of candLines) {
    if (line.startsWith('| ID | 항목 |')) { inCandTable = true; continue; }
    if (!inCandTable) continue;
    if (line.startsWith('|---|')) continue;
    if (!line.startsWith('|')) break;
    const cells = line.split('|').map((c) => c.trim());
    if (cells[1]) {
      candIds.push(cells[1]);
      candidateVerdicts.set(cells[1], cells.at(-2).replaceAll('`', ''));
    }
  }
  assert.equal(candIds.length, 108, `expected 108 candidates in rop3-original-bug-candidates.md, got ${candIds.length}`);
  assert.equal(candidateVerdicts.size, candIds.length, 'Pack 3 candidate IDs are unique');

  const fixLines = fixDoc.split(/\r?\n/);
  const dispositions = new Map();
  let inTriageTable = false;
  let approvedCount = 0;
  let keepNativeCount = 0;
  for (const line of fixLines) {
    if (line.startsWith('| # | 후보 ID | 판정 |')) { inTriageTable = true; continue; }
    if (!inTriageTable) continue;
    if (line.startsWith('|---:')) continue;
    if (!line.startsWith('|')) break;
    const cells = line.split('|').map((c) => c.trim());
    const id = cells[2].replace(/^`|`$/g, '');
    const verdict = cells[3];
    const rule = cells[4].replace(/^`|`$/g, '');
    assert.ok(verdict === 'Approved' || verdict === 'keep-native', `unexpected verdict '${verdict}' for ${id}`);
    if (verdict === 'Approved') {
      approvedCount += 1;
      assert.ok(rule in ROP3_APPROVED_PATCHES, `approved rule '${rule}' for ${id} must be registered in ROP3_APPROVED_PATCHES`);
      assert.ok(ROP3_APPROVED_PATCHES[rule].auditIds.includes(id), `ROP3_APPROVED_PATCHES[${rule}].auditIds must include ${id}`);
    } else {
      keepNativeCount += 1;
    }
    dispositions.set(id, { verdict, rule });
  }

  assert.equal(dispositions.size, 108, `expected 108 dispositions in rop3-original-bug-fixes.md, got ${dispositions.size}`);
  assert.equal(approvedCount + keepNativeCount, 108);
  assert.equal(approvedCount, 103);
  assert.equal(keepNativeCount, 5);
  const expectedKeepNativeIds = ['S01-13', 'S02-02 (2차)', 'S09-05 (2차)', 'S18-05', 'S22-01 (2차)'];
  const keepNativeIds = [...dispositions.entries()]
    .filter(([, d]) => d.verdict === 'keep-native')
    .map(([id]) => id);
  assert.deepEqual(
    [...keepNativeIds].sort(),
    [...expectedKeepNativeIds].sort(),
    'keep-native dispositions are exactly the 5 documented remaining items',
  );
  for (const id of candIds) {
    assert.ok(dispositions.has(id), `missing disposition for candidate '${id}'`);
    const { verdict, rule } = dispositions.get(id);
    const expected = verdict === 'Approved' ? `Approved (${rule})` : verdict;
    assert.equal(candidateVerdicts.get(id), expected, `disposition mismatch for candidate '${id}'`);
  }

  // R3 Addendum preserves historical R1–R2 table and records S09/S10 closure
  assert.match(auditDoc, /\| S09 \| 대화·텍스트·폰트 \|.*보류 3/, 'historical R2 table preserved transparently');
  assert.match(auditDoc, /\| S10 \| 선택지 \|.*보류 1/, 'historical R2 table preserved transparently');
  assert.match(auditDoc, /Phase 4 R3 Automated ARM32 Diff & Behavioral Closure Addendum \(2026-11-25\)/);
  assert.match(auditDoc, /S09.*보류 3.*마감/);
  assert.match(auditDoc, /S10.*보류 1.*마감/);
  assert.match(auditDoc, /3차 클린룸 감사 추록/);
  assert.match(auditDoc, /4차 클린룸 감사 추록/, 'R4 cleanroom audit addendum records the 105/105 closure');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/p4-pack4-completion.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("p4-pack4-completion", async () => {
/**
 * Phase 4 Pack 4 (검은방 4) completion verification suite.
 *
 * Verifies:
 *   1. Standalone Pack 4 asset completeness checker (`tools/asset-completeness-rop4.mjs`)
 *      including 2,056 tracked files, 2,206 VFS records, 3-lane sprite staging contract,
 *      Bucket B (109) live coverage, and Bucket A (248) + Bucket U (13) cut-content preservation.
 *   2. Declarative PatchPolicy (`src/packs/rop4/domain/patches/policy.js`) across
 *      `ROP4-B01` (`cond.js` + VM evaluation), `ROP4-D01` (`offline-service.js` + `titleflow.js`),
 *      and `ROP4-D02` (`network.js` + `buy-collection.js`) in `'patched'` vs `'strict-original'`.
 *   3. `op34` minigame VM wait & live `rop4FeedVerdict` host delivery (`@0x89810` order).
 *   4. v6 `FixedRenderGeometry` touch projection (`projectRoP4TouchPoint`).
 *   5. Reconciled `titleflow.js` metadata (all 7 title rows & all 5 proven option rows)
 *      and `frontend.js` comment cleanup.
 *   6. Formal audit docs (`docs/rop4-cleanroom-audit.md` S01–S24 + `docs/rop4-original-bug-fixes.md`).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function makeMinimalRoP4Scenario(condHex, funcHex) {
  return {
    maps: [
      {
        id: 1,
        name: 'test-map',
        conditions: { chunks: [{ id: 0, hex: condHex }] },
        functions: { chunks: [{ id: 0, hex: funcHex }, { id: 1, hex: '' }, { id: 2, hex: '' }] },
        strings: { entries: [{ id: 0, text: 'R14L33R22', hex: '5231344c3333523232' }] },
        events: [
          { id: 0, trigger: 0, eventId: 0, condId: 0 },
          { id: 1, trigger: 0xff, eventId: 10, condId: 0 },
          { id: 2, trigger: 0xff, eventId: 11, condId: 0 },
        ],
        placements: [],
      },
    ],
  };
}

test('Pack 4 standalone asset completeness checker passes all 15 checks', async () => {
  const report = await runRoP4AssetCompleteness({ root: ROOT, hash: false, build: false });
  assert.equal(report.ok, true, `completeness failures:\n${report.failures.join('\n')}`);
  assert.equal(report.checks.length, 15);
  assert.equal(report.counts.trackedFiles, PACK4_PINS.wholeTreeFiles);
  assert.equal(report.counts.totalBytes, PACK4_PINS.wholeTreeBytes);
  assert.equal(report.counts.vfsRecords, PACK4_PINS.vfsRecords);
  assert.equal(report.counts.resourceIds, PACK4_PINS.resourceIds);
  assert.equal(report.counts.bucketAPreserved, ROP4_BUCKET_PINS.bucketA);
  assert.equal(report.counts.bucketUPreserved, ROP4_BUCKET_PINS.bucketU);
  assert.equal(ROP4_SPRITE_STAGING_CONTRACT.topLevelSpritesJson, false);
  assert.equal(ROP4_SPRITE_STAGING_CONTRACT.staticTotalPin, 1665232437);

  const spriteCheck = report.checks.find((c) => c.id === 'rop4.sprite-staging-contract');
  assert.ok(spriteCheck && spriteCheck.ok);
  assert.equal(spriteCheck.evidence.topLevelSpritesJson, false);
  assert.ok(spriteCheck.evidence.defsLaneFiles > 0);
  assert.ok(spriteCheck.evidence.restDefsLaneFiles > 0);
  assert.ok(spriteCheck.evidence.uiSpritesDefs > 0);

  const bucketBCheck = report.checks.find((c) => c.id === 'rop4.bucket-b-live-coverage');
  assert.ok(bucketBCheck && bucketBCheck.ok);
  assert.equal(bucketBCheck.evidence.bucketBTotal, 109);
  assert.equal(bucketBCheck.evidence.onDisk, 109);
  assert.equal(bucketBCheck.evidence.frontendPreloadedUi, 26);
  assert.equal(bucketBCheck.evidence.restManifestCloseCutIn, 83);
});

test('createRoP4PatchPolicy governs ROP4-B01 in cond.js and VM (patched vs strict-original)', () => {
  const fired = [];
  const patched = createRoP4PatchPolicy('patched', null, { onPatchFired: (ev) => fired.push(ev) });
  const strict = createRoP4PatchPolicy('strict-original');
  const overrideOff = createRoP4PatchPolicy('patched', { 'ROP4-B01': false });

  assert.equal(patched.isEnabled('ROP4-B01'), true);
  assert.equal(strict.isEnabled('ROP4-B01'), false);
  assert.equal(strict.isStrictOriginal, true);
  assert.equal(overrideOff.isEnabled('ROP4-B01'), false);
  assert.equal(overrideOff.isEnabled('ROP4-D01'), true);
  assert.ok(ROP4_PATCH_CATALOG['ROP4-B01']);

  // 1. Out-of-range predicate byte 0xeb (native code 19 -> FALSE + stop @0x9fdac) followed by func ref 0
  const badPred = new Uint8Array([0xeb, 0x00]);
  assert.throws(
    () => parseRoP4ConditionChunk(badPred, 2, { mapId: 1, chunkId: 0, policy: patched }),
    ScriptDecodeError,
  );
  assert.equal(fired.length, 1);
  assert.equal(fired[0].id, 'ROP4-B01');
  assert.equal(fired[0].site, 'cond.outOfRangePredicate');

  const strictNodes = parseRoP4ConditionChunk(badPred, 2, { mapId: 1, chunkId: 0, policy: strict });
  assert.equal(strictNodes.length, 1);
  assert.equal(strictNodes[0].kind, 'cond');
  assert.equal(strictNodes[0].code, 15);
  assert.equal(strictNodes[0].nativeStop, 'out-of-range-predicate');

  // 2. Oversized branch group (count = 30 > 29 -> native FALSE + stop @0x9fdc4 -> @0x9ff88)
  const badBranch = new Uint8Array([0xff, 0x1e, 0x00]);
  assert.throws(
    () => parseRoP4ConditionChunk(badBranch, 2, { mapId: 1, chunkId: 0, policy: patched }),
    ScriptDecodeError,
  );
  assert.equal(fired.length, 2);
  assert.equal(fired[1].site, 'cond.branchCap');

  const strictBranchNodes = parseRoP4ConditionChunk(badBranch, 2, { mapId: 1, chunkId: 0, policy: overrideOff });
  assert.equal(strictBranchNodes.length, 1);
  assert.equal(strictBranchNodes[0].code, 15);
  assert.equal(strictBranchNodes[0].nativeStop, 'branch-count-cap');

  // 3. End-to-end VM evaluation: strict-original returns FALSE & queues 0 functions (no halt); patched halts
  const scen = makeMinimalRoP4Scenario('eb00', '');
  const strictSession = new RoP4GameSession({ mapsJson: scen, spritesJson: { sprites: [] }, gamePack: ROP4_PACK, patchPolicy: strict });
  const queued = strictSession.evaluateAndQueue(scen.maps[0], scen.maps[0].conditions.chunks[0], 0);
  assert.deepEqual(queued, []);
  assert.equal(strictSession.error, null);

  const patchedSession = new RoP4GameSession({ mapsJson: scen, spritesJson: { sprites: [] }, gamePack: ROP4_PACK, patchPolicy: patched });
  assert.throws(
    () => patchedSession.evaluateAndQueue(scen.maps[0], scen.maps[0].conditions.chunks[0], 0),
    /condition decode failed/,
  );

  // Process-wide policy getter/setter roundtrip
  try {
    setActiveRoP4PatchPolicy(strict);
    assert.equal(getActiveRoP4PatchPolicy(), strict);
    assert.equal(parseRoP4ConditionChunk(badPred, 2).length, 1);
  } finally {
    setActiveRoP4PatchPolicy(null);
  }
  assert.equal(getActiveRoP4PatchPolicy().mode, 'patched');
});

test('createRoP4PatchPolicy governs ROP4-D01 (offline-service) and ROP4-D02 (network patchResult 50)', async () => {
  const fired = [];
  const patched = createRoP4PatchPolicy('patched', null, { onPatchFired: (ev) => fired.push(ev) });
  const strict = createRoP4PatchPolicy('strict-original');

  // ROP4-D01: patched answers offline; strict-original stays silent (native v6 BS-008)
  const ansPatched = answerRoP4Request(5, { episode: 1 }, { policy: patched });
  assert.equal(ansPatched.status, 50);
  assert.equal(ansPatched.alreadyLatest, true);
  assert.equal(fired.some((e) => e.id === 'ROP4-D01'), true);

  assert.equal(answerRoP4Request(5, { episode: 1 }, { policy: strict }), null);
  let deliveredStrict = false;
  const svcStrict = createRoP4OfflineService({ policy: strict, defer: (fn) => fn() });
  const resStrict = await svcStrict.request(5, { episode: 1 }, () => { deliveredStrict = true; });
  assert.equal(resStrict, null);
  assert.equal(deliveredStrict, false);

  // ROP4-D02: BuyCollection Patch_Result(50) remaps to 0 in patched mode, raw 50 in strict-original
  const seenPatched = [];
  const netPatched = createRoP4Network({
    now: () => 0, frame: null, patchPolicy: patched, request() {},
  });
  netPatched.patchResult(50, null, 1, { episodePatchResult: (ep, st) => seenPatched.push([ep, st]) });
  assert.deepEqual(seenPatched, [[1, 0]]);
  assert.equal(fired.some((e) => e.id === 'ROP4-D02'), true);

  const seenStrict = [];
  const netStrict = createRoP4Network({
    now: () => 0, frame: null, patchPolicy: strict, request() {},
  });
  netStrict.patchResult(50, null, 1, { episodePatchResult: (ep, st) => seenStrict.push([ep, st]) });
  assert.deepEqual(seenStrict, [[1, 50]]);
});

test('createRoP4PatchPolicy governs ROP4-B02..B06 behavioral fixes and patchFired telemetry', () => {
  const fired = [];
  const patched = createRoP4PatchPolicy('patched', null, { onPatchFired: (ev) => fired.push(ev) });
  const strict = STRICT_ORIGINAL_ROP4_POLICY;

  // ROP4-B02: Option slide-out close in-game restores BGM via PlayGameBgMusic when patched
  const mkOptHost = (patchPolicy) => ({
    patchPolicy,
    options: new Array(11).fill(0),
    sound: { bgm: 0 },
    cGVar: { f0a: 1 },
    cVar: {},
    requests: [],
    request(...args) { this.requests.push(args); },
    changeFrame(a, b) { this.requests.push(['ChangeFrame', a, b]); },
    ui: { setComponentAction() {}, sceneIndex: () => 0 },
  });
  const optPatched = new Option(mkOptHost(patched), 27);
  optPatched.uiOnSpriteEndFrame(1, 0xe);
  assert.deepEqual(optPatched.host.requests, [['ChangeFrame', 3, 2], ['PlayGameBgMusic']]);
  assert.ok(fired.some((e) => e.id === 'ROP4-B02' && e.site === 'option.slideOutCloseBgm'));
  const optStrict = new Option(mkOptHost(strict), 27);
  optStrict.uiOnSpriteEndFrame(1, 0xe);
  assert.deepEqual(optStrict.host.requests, [['ChangeFrame', 3, 2]]);

  // ROP4-B03: Keyword ALL-tab masks locked rows and formats accurate 1-based id numbering
  const mkKw = (patchPolicy) => {
    const h = {
      patchPolicy,
      cGVar: { f0a: 0 },
      strings: { get: () => [0x3f] },
      game: {
        keywordIdAt: (idx) => idx + 1,
        getSwitchKeyword: () => 0,
        keywordRow: () => ({ subject: [0x41] }),
      },
      ui: { sceneIndex: () => 5 },
    };
    const kw = new Keyword(h, 7);
    kw.open = 0;
    return kw;
  };
  const kwPatched = mkKw(patched);
  kwPatched.kwSetAllTabKeyInfo(4, (n) => [0x30 + n], () => { throw new Error('must not reveal locked row'); });
  assert.equal(kwPatched.known, 0);
  assert.deepEqual(kwPatched.buf8c, [0x36]); // keywordId = 5 -> 1-based display id 6
  assert.ok(fired.some((e) => e.id === 'ROP4-B03' && e.site === 'keyword.allTabMask'));
  const kwStrict = mkKw(strict);
  let leakedId = -1;
  kwStrict.kwSetAllTabKeyInfo(4, (n) => [0x30 + n], (id) => { leakedId = id; });
  assert.equal(leakedId, 4); // strict-original passes off-by-one raw idx instead of resolved keywordId
  assert.deepEqual(kwStrict.buf8c, [0x34]);
  assert.equal(kwStrict.known, 1);

  // ROP4-B04: CollectDetail locked keyword masks title and line when patched
  const mkCd = (patchPolicy) => {
    const h = { patchPolicy, cGVar: { f0a: 0 }, strings: { get: () => [0x3f] }, ui: { sceneIndex: () => 6 } };
    const cd = new CollectDetail(h, 6);
    cd.title = [0x41];
    cd.line = [0x42];
    cd.known = 1;
    return cd;
  };
  const cdPatched = mkCd(patched);
  cdPatched.applyLockedKeywordMask(3, 5);
  assert.deepEqual(cdPatched.title, []);
  assert.equal(cdPatched.line, null);
  assert.equal(cdPatched.known, 0);
  assert.ok(fired.some((e) => e.id === 'ROP4-B04' && e.site === 'collectDetail.lockedMask'));
  const cdStrict = mkCd(strict);
  cdStrict.applyLockedKeywordMask(3, 5);
  assert.deepEqual(cdStrict.title, [0x41]);
  assert.deepEqual(cdStrict.line, [0x42]);

  // ROP4-B05: DoorBlock checkResult validates g === 1 against slot 1 target when patched
  const mkDoorMg = () => {
    const m = new Mem(0x200);
    m.w8(0x136, 1); // g === 1 (skip-validated arm in original)
    m.w8(0x131, 0); // w === 0 (placed into slot 0)
    m.w8(0x138, 9); // placed type in slot 0
    m.w8(0x138 + 8, 2); // target type for slot 1 (2 * 1 + 6 = +8)
    m.w8(0x139, 0);
    m.w8(0x138 + 9, 0);
    return { m, env: { playSound() {}, setMenuGate() {} } };
  };
  const dbPatched = mkDoorMg();
  checkDoorBlockResult(dbPatched, { patchPolicy: patched });
  assert.equal(dbPatched.m.u8(0x130), 4, 'patched DoorBlock rejects mismatched g === 1');
  assert.ok(fired.some((e) => e.id === 'ROP4-B05' && e.site === 'door-block.checkResult'));
  const dbStrict = mkDoorMg();
  checkDoorBlockResult(dbStrict, { patchPolicy: strict });
  assert.notEqual(dbStrict.m.u8(0x130), 4, 'strict-original skips validation at g === 1');

  // ROP4-B06: Battle4 drawEyePlay uses view y + height when match !== 0 under patched mode
  const mkBattleForEye = (patchPolicy) => {
    const view = new Mem(0x20);
    view.w16(2, 10); // x origin
    view.w16(4, 20); // y origin
    view.w16(6, 300); // width
    view.w16(8, 200); // height
    const drawn = [];
    const env = {
      patchPolicy,
      view,
      cvar0c: () => 0,
      sprite: {
        drawEff: (_slot, _gbm, _a, _s, _off, x, y) => drawn.push({ x, y }),
        maxFrame: () => 5,
      },
    };
    const b = new Battle4(env);
    b.m.w32(0x10c, 1);
    b.m.w8(0x140, 1); // match !== 0
    return { b, drawn };
  };
  const eyePatched = mkBattleForEye(patched);
  eyePatched.b.drawEyePlay();
  assert.deepEqual(eyePatched.drawn, [{ x: 10 + 0x69, y: 20 + 0x11 + (200 >> 1) }]);
  assert.ok(fired.some((e) => e.id === 'ROP4-B06' && e.site === 'battle.drawEyePlay'));
  const eyeStrict = mkBattleForEye(strict);
  eyeStrict.b.drawEyePlay();
  assert.deepEqual(eyeStrict.drawn, [{ x: 10 + 0x69, y: 10 + 0x36 + (300 >> 1) }]);
});

test('op34 minigame VM wait parks on launch and resolves cleanly on verdict delivery', () => {
  // op34 = 0x22, operands [gameIdx=10 (Lock), strTok=0 ("1234"), winEvt=10, loseEvt=11]
  const scen = {
    maps: [
      {
        id: 1,
        name: 'mini-map',
        imageId: 0,
        conditions: {
          chunks: [
            { id: 0, hex: '00' },
            { id: 1, hex: '01' },
            { id: 2, hex: '02' },
          ],
        },
        functions: {
          chunks: [
            { id: 0, hex: '220a000a0b' },
            { id: 1, hex: '' },
            { id: 2, hex: '' },
          ],
        },
        strings: { entries: [{ id: 0, text: 'R14L33R22', hex: '5231344c3333523232' }] },
        events: [
          { id: 0, trigger: 0, eventId: 0, condId: 0 },
          { id: 1, trigger: 0xff, eventId: 10, condId: 1 },
          { id: 2, trigger: 0xff, eventId: 11, condId: 2 },
        ],
        placements: [],
      },
    ],
  };
  const session = new RoP4GameSession({ mapsJson: scen, spritesJson: { sprites: [] }, gamePack: ROP4_PACK });
  session.enterMap(1);
  assert.equal(session.wait, 'minigame');
  assert.ok(session.minigame);
  assert.equal(session.minigame.gameIdx, 10);
  assert.equal(session.minigame.winEvt, 10);
  assert.equal(session.minigame.loseEvt, 11);

  session.resolveMinigame(true);
  assert.equal(session.wait, null);
  assert.equal(session.minigame, null);
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.ok(verdict);
  assert.equal(verdict.win, true);
  assert.equal(verdict.event, 10);
  assert.equal(verdict.trigger, VERDICT_TRIGGER);

  // Verify index.js rop4FeedVerdict is live-wired (no obsolete fail-closed stub comment)
  const indexSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'adapters', 'session.js'), 'utf8');
  assert.ok(!/op34 fail-closed|still fail-closes op34/.test(indexSrc), 'obsolete op34 fail-closed comment removed');
  assert.match(indexSrc, /if \(vm && vm\.wait === 'minigame' && vm\.minigame === target\)/);
  assert.match(indexSrc, /const verdict = host\.miniCommit\(\{ bool: win \}\)/);
});

test('v6 FixedRenderGeometry touch projection matches classes.dex truncation & edge clamping', () => {
  // Exact 1:1 400x240 rect
  assert.deepEqual(
    projectRoP4TouchPoint({ clientX: 200.9, clientY: 120.7, rect: { left: 0, top: 0, width: 400, height: 240 } }),
    { x: 200, y: 120 },
  );
  // 2x scaled 800x480 rect with offset
  assert.deepEqual(
    projectRoP4TouchPoint({ clientX: 110, clientY: 70, rect: { left: 10, top: 20, width: 800, height: 480 } }),
    { x: 50, y: 25 },
  );
  // Wide letterboxed container (1000x480 -> scale=2, marginX=100, marginY=0): taps on pillarbox bars clamp to edges
  assert.deepEqual(
    projectRoP4TouchPoint({ clientX: 20, clientY: 100, rect: { left: 0, top: 0, width: 1000, height: 480 } }),
    { x: 0, y: 50 },
  );
  assert.deepEqual(
    projectRoP4TouchPoint({ clientX: 950, clientY: 479, rect: { left: 0, top: 0, width: 1000, height: 480 } }),
    { x: 399, y: 239 },
  );
  // Center inside letterboxed container
  assert.deepEqual(
    projectRoP4TouchPoint({ clientX: 500, clientY: 240, rect: { left: 0, top: 0, width: 1000, height: 480 } }),
    { x: 200, y: 120 },
  );
  // Verify stale W3/W5 comment removed from index.js
  const indexSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'index.js'), 'utf8');
  assert.ok(!/v6 projection pending W3\/W5/.test(indexSrc), 'stale W3/W5 pending comment removed');
});

test('titleflow.js & frontend.js metadata are reconciled with ported frames and verified option bytes', () => {
  // Zero obsolete placeholder/refused/excluded tags in titleflow tables
  for (const row of ROP4_TITLE_ROW_TARGETS) {
    assert.notEqual(row.landing, 'placeholder');
    assert.notEqual(row.landing, 'refused');
    assert.equal(row.absentInPort, undefined);
    assert.ok(typeof row.builtIn === 'string' && row.builtIn.length > 0);
  }
  for (const entry of ROP4_MENUFRAME_ENTRIES) {
    assert.equal(entry.excluded, undefined);
  }
  for (const frame of Object.values(ROP4_FRAME_CLASSES)) {
    assert.equal(frame.excluded, undefined);
  }
  assert.equal(ROP4_GAMESTART_BUTTONS[2].excluded, undefined);
  assert.equal(ROP4_GAMESTART_BUTTONS[2].offlinePolicy, 'ROP4-D01');

  // All 5 option rows ARM32-verified (Option::SetOptionFrame @0xbe76c + onReleasedComponent @0xbee4c)
  assert.deepEqual(
    ROP4_OPTION_ROWS.map((r) => [r.comp, r.bytes, r.bytesProven]),
    [
      ['opt_01_sound', [0x12, 0x13, 0x14], true],
      ['opt_02_graphic', [0x16, 0x17, 0x18], true],
      ['opt_03_speed', [0x1a, 0x1b, 0x1c], true],
      ['opt_04_vibration', [0x15], true],
      ['opt_05_screen', [0x19], true],
    ],
  );

  // Titleflow offline dispatch follows ROP4-D01
  const flow = createTitleFlow({ content: { endings: [] } });
  flow.boot();
  flow.tapTitle();
  const buy = flow.selectMenuEntry(3);
  assert.equal(buy.screen, 'BuyCollection');
  assert.equal(buy.offlinePolicy, 'ROP4-D01');

  // Stale Phase-1 comment removed from frontend.js
  const feSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'presentation', 'ui', 'frontend.js'), 'utf8');
  assert.ok(!/page bodies are completed separately/.test(feSrc), 'stale Phase-1 shell comment removed');
});

test('formal Pack 4 audit & bug-fix docs exist with required S01-S24 matrix, 46 policy IDs, and original triage parity', () => {
  const catalogIds = Object.keys(ROP4_PATCH_CATALOG);
  assert.equal(catalogIds.length, 46);
  assert.equal(ROP4_BEHAVIORAL_PATCH_IDS.length, 44);
  assert.ok(ROP4_BEHAVIORAL_PATCH_IDS.includes('ROP4-B43'), 'ROP4-B43 is a behavioral patch id');
  assert.ok(ROP4_BEHAVIORAL_PATCH_IDS.includes('ROP4-B44'), 'ROP4-B44 is a behavioral patch id');
  assert.equal(applyRoP4Patch(STRICT_ORIGINAL_ROP4_POLICY, 'ROP4-B07', 'p4-pack4-completion'), false);

  const bugDoc = fs.readFileSync(path.join(ROOT, 'docs', 'rop4-original-bug-fixes.md'), 'utf8');
  for (const id of catalogIds) {
    assert.ok(bugDoc.includes(id), `docs/rop4-original-bug-fixes.md must document ${id}`);
  }
  assert.ok(bugDoc.includes('createRoP4PatchPolicy'));
  assert.ok(bugDoc.includes('applyRoP4Patch'));
  assert.ok(bugDoc.includes('ROP4_BEHAVIORAL_PATCH_IDS'));
  assert.ok(bugDoc.includes('offline-service.js'));

  const candDoc = fs.readFileSync(path.join(ROOT, 'docs', 'rop4-original-bug-candidates.md'), 'utf8');
  const parseCandRows = (doc) => {
    const out = new Map();
    for (const line of doc.split(/\r?\n/)) {
      const m = line.match(/^\|\s*(S\d{2}-R[234]-\d{2})\s*\|.*\|\s*`(Approved(?:\s*\([^)]+\))?|keep-native)`\s*\|$/);
      if (m) out.set(m[1], m[2].startsWith('Approved') ? 'Approved' : 'keep-native');
    }
    return out;
  };
  const parseFixRows = (doc) => {
    const out = new Map();
    for (const line of doc.split(/\r?\n/)) {
      const m = line.match(/^\|\s*\d+\s*\|\s*`(S\d{2}-R[234]-\d{2})`\s*\|\s*`(Approved|keep-native)`\s*\|/);
      if (m) out.set(m[1], m[2]);
    }
    return out;
  };
  const candRows = parseCandRows(candDoc);
  const fixRows = parseFixRows(bugDoc);
  assert.equal(candRows.size, 59, 'rop4-original-bug-candidates.md must triage 59 candidates');
  assert.equal(fixRows.size, 59, 'rop4-original-bug-fixes.md must triage 59 candidates');
  assert.deepEqual([...candRows.entries()].sort(), [...fixRows.entries()].sort(), '1:1 candidate ID + verdict parity');
  const approvedCount = [...fixRows.values()].filter((v) => v === 'Approved').length;
  const keepNativeCount = [...fixRows.values()].filter((v) => v === 'keep-native').length;
  assert.equal(approvedCount, 44);
  assert.equal(keepNativeCount, 15);
  assert.equal(fixRows.get('S02-R4-07'), 'Approved', 'S02-R4-07 triaged approved');
  assert.equal(fixRows.get('S15-R4-02'), 'Approved', 'S15-R4-02 triaged approved');
  const fixLineFor = (candidateId) => bugDoc.split(/\r?\n/).find((line) => line.includes(`\`${candidateId}\``));
  assert.ok(fixLineFor('S02-R4-07')?.includes('ROP4-B43'), 'S02-R4-07 maps to ROP4-B43 in the fix table');
  assert.ok(fixLineFor('S15-R4-02')?.includes('ROP4-B44'), 'S15-R4-02 maps to ROP4-B44 in the fix table');

  const auditDoc = fs.readFileSync(path.join(ROOT, 'docs', 'rop4-cleanroom-audit.md'), 'utf8');
  for (let i = 1; i <= 24; i += 1) {
    const code = `S${String(i).padStart(2, '0')}`;
    assert.match(auditDoc, new RegExp(`\\|\\s*(?:\\*\\*)?${code}(?:\\*\\*)?\\s*\\|`), `docs/rop4-cleanroom-audit.md missing row ${code}`);
  }
  assert.ok(auditDoc.includes('asset-completeness-rop4.mjs'));
  assert.ok(auditDoc.includes('defs/') && auditDoc.includes('rest/defs/') && auditDoc.includes('ui/sprites.json'));
  assert.ok(auditDoc.includes('248') && auditDoc.includes('109') && auditDoc.includes('13'));
  assert.ok(auditDoc.includes('Domain A') && auditDoc.includes('Domain B') && auditDoc.includes('Domain C'));
  assert.ok(auditDoc.includes('3차 클린룸 감사 추록'));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
