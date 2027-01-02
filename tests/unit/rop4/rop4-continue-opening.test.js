/**
 * P4-A13 regression: Continue must not run a New Game opening first.
 *
 * Repro state: the stored Common record has ending 36 unlocked and the
 * hidden ending 37 locked, episode 2 (chapter 3) is purchased, and slot 0
 * holds a manual save at room idle in map 202. A real New Game funnel with
 * that Common legitimately walks scene 0 -> 48 (arm: endBit(36) &&
 * buyItems[1]) -> map 287, whose entry dialogue chain ends in op111(37)
 * and a quicksave park. Continue used to drain that whole opening before
 * restoring the slot, so the import then failed with "room busy
 * (wait=quicksave)" and the shell stayed in the funnel phase.
 *
 * The regression drives the production seam,
 * `createRop4FrontendBridge(host)` -> `host.showFunnel({ restore: 0 })`,
 * with a real boot (`createRoP4Boot` inside the funnel) and a simple fake
 * host around it (shell/surface seams only). Before the fix the Continue
 * tests fail at map 287 in a quicksave wait with ending 37 latched in the
 * session; after the fix Continue imports the slot into the clean session
 * and lands back at map 202 with 37 still locked. The New Game guard pins
 * the other side: a real New Game still opens the hidden path to map 287.
 *
 * The slot save is seeded with the game's own writers
 * (`saveRoP4Slot` / `saveRoP4KGame` / `saveRoP4Profile` / `saveRoP4Cash`)
 * from a real boot session parked at room idle in map 202. The funnel
 * boot receives no explicit storage, so (as in the browser) its preload
 * seam reads `globalThis.localStorage`; the test points that at the same
 * in-memory store the host's `storageOf` serves, and restores it after.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP4Boot } from '../../../src/packs/rop4/adapters/boot.js';
import { createRop4FrontendBridge } from '../../../src/packs/rop4/adapters/frontend-bridge.js';
import { createRop4StorageBridge } from '../../../src/packs/rop4/adapters/storage-bridge.js';
import { createRoP4PatchPolicy } from '../../../src/packs/rop4/domain/patches/policy.js';
import {
  ROP4_OPTION_DEFAULTS, loadRoP4Cash, loadRoP4Profile, peekRoP4Slot,
  saveRoP4Cash, saveRoP4KGame, saveRoP4Profile, saveRoP4Slot,
} from '../../../src/packs/rop4/application/save.js';
import {
  decodeCommon4, emptyCommonLanes4, encodeCommon4, get2Bit4, set2Bit4, setBit4,
} from '../../../src/packs/rop4/domain/common-record.js';
import { ROP4_BUY_FLAG_ID, defaultCash4, setBuyItem4 } from '../../../src/packs/rop4/domain/bonus.js';
import { getNativeMxFont, setNativeMxFont } from '../../../src/packs/rop4/presentation/render/native-font.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(
  fs.readFileSync(path.join(A4, String(p).replace(/^\/?assets4\//, '')), 'utf8'),
);

const SAVED_MAP = 202;
const TRUE_ENDING = 36;
const HIDDEN_ENDING = 37;
const HIDDEN_MAP = 287;

/** In-memory Web-Storage-shaped store, optionally seeded from a snapshot. */
function memoryStorage(seedEntries = {}) {
  const entries = new Map(Object.entries(seedEntries));
  const storage = {
    getItem: (k) => (entries.has(k) ? entries.get(k) : null),
    setItem: (k, v) => { entries.set(k, String(v)); },
    removeItem: (k) => { entries.delete(k); },
    key: (i) => [...entries.keys()][i] ?? null,
    get length() { return entries.size; },
  };
  return { storage, entries };
}

/** Boots install the staged MX font globally; put the prior font back. */
async function preservingFont(fn) {
  const prior = getNativeMxFont();
  try {
    return await fn();
  } finally {
    setNativeMxFont(prior);
  }
}

/**
 * Reset transient script dispatch at the saved room. A manual save exists
 * only at room idle, so if fresh-bank entry parks on a host wait (or hops
 * on), drop the dispatch state at map 202 — the same park technique the
 * host-flow tests use — before exporting the checkpoint.
 */
function parkAtSavedRoom(boot) {
  const sess = boot.session;
  const clearDispatch = () => {
    sess.funcQueue.length = 0;
    sess.wait = null;
    sess.pendingRequest = null;
    sess.pendingMapId = null;
    sess.rop4PendingGoto = null;
  };
  if (sess.mapId === SAVED_MAP && sess.wait === null && sess.funcQueue.length === 0
    && sess.pendingRequest == null && sess.pendingMapId == null) {
    return;
  }
  clearDispatch();
  if (sess.mapId !== SAVED_MAP) {
    sess.loadMap(SAVED_MAP);
    clearDispatch();
  }
  boot.syncSceneFromVm();
}

/**
 * Seed the repro device and return a storage snapshot: Common with ending
 * 36 unlocked / 37 locked (and the ending-seen mission bit), Cash with
 * episode 2 purchased, and a slot-0 manual save at room idle in map 202.
 * Seeded once and cloned per run; the checkpoint is policy-independent.
 */
async function seedContinueSnapshot() {
  const { storage, entries } = memoryStorage();

  const endings = new Array(11).fill(0);
  set2Bit4(endings, TRUE_ENDING, 1); // 37 stays locked
  const mission = new Array(4).fill(0);
  setBit4(mission, 5, 1); // op111's ending-seen mission, as a real unlock leaves it
  const common = encodeCommon4({ ...emptyCommonLanes4(), endings, mission });
  saveRoP4Profile(storage, { options: [...ROP4_OPTION_DEFAULTS], endings: [...endings], common });

  const cash = defaultCash4(); // bit 0 of buy byte 2: the fresh-device default
  setBuyItem4(cash, ROP4_BUY_FLAG_ID, 1, 1); // buy byte 2 bit 1: episode 2 purchased
  saveRoP4Cash(storage, cash);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 3], 'seed cash: episode 2 purchased');

  const boot = await preservingFont(() => createRoP4Boot({
    fetchJson,
    canvas: { width: 0, height: 0, getContext: () => null },
    storage,
  }));
  const sess = boot.session;
  assert.equal(get2Bit4(sess.profile.endings, TRUE_ENDING), 1, 'seed boot preloads Common ending 36');
  assert.equal(get2Bit4(sess.profile.endings, HIDDEN_ENDING), 0, 'seed boot preloads hidden ending locked');
  assert.deepEqual(sess.game.buyItems, [1, 1], 'seed boot preloads the purchased episode 2');
  sess.game.kgame4 = { playTimeMs: 1234567, allClear192E: 1 };

  sess.loadMap(SAVED_MAP);
  boot.syncSceneFromVm();
  boot.runToIdle({});
  boot.syncSceneFromVm();
  parkAtSavedRoom(boot);
  assert.equal(sess.mapId, SAVED_MAP, 'seed session is in the saved room');
  assert.equal(sess.wait, null, 'seed session is at room idle');
  assert.equal(sess.funcQueue.length, 0, 'seed session has no queued script');

  saveRoP4Slot(storage, sess, { slot: 0 });
  saveRoP4KGame(storage, sess.kgame4Record(), { slot: 0 });
  const peeked = peekRoP4Slot(storage, { slot: 0 });
  assert.equal(peeked?.ok, true, 'seeded slot 0 validates');
  assert.equal(peeked.envelope.checkpoint.mapId, SAVED_MAP, 'seeded checkpoint is map 202');
  assert.equal(get2Bit4(peeked.envelope.checkpoint.endings, TRUE_ENDING), 1, 'seed checkpoint carries ending 36');
  assert.equal(get2Bit4(peeked.envelope.checkpoint.endings, HIDDEN_ENDING), 0, 'seed checkpoint keeps 37 locked');

  return Object.fromEntries(entries);
}

let seededSnapshotPromise = null;
function seededSnapshot() {
  seededSnapshotPromise ??= seedContinueSnapshot();
  return seededSnapshotPromise;
}

/**
 * The simple fake host around the real frontend/storage bridges: real
 * boot/fetch/storage, stubbed shell and surface seams, and a deterministic
 * clock (each read jumps one frame period, so the funnel's timed settle
 * always makes progress without wall-clock dependence).
 */
function makeHost({ storage, patchPolicy, enterMode }) {
  let clockMs = 0;
  const notifications = [];
  const paints = [];
  const host = {
    ports: { storage },
    canvas: {
      dataset: {}, width: 400, height: 240,
      addEventListener() {}, removeEventListener() {},
      getContext: () => null,
    },
    shell: {},
    doc: { hidden: false, addEventListener() {}, removeEventListener() {} },
    win: null,
    gate: { isCurrent: () => true },
    token: 1,
    fetchJson,
    siteBase: () => '',
    vibrate: () => {},
    patchPolicy,
    rop4PatchPolicy: patchPolicy,
    notify: (message) => { notifications.push(String(message)); },
    paint: (title, buttons) => {
      paints.push({ title, buttons: (buttons ?? []).map((b) => b.label) });
    },
    hudPumpStart: () => {},
    pumpEnsure: () => {},
    installSurfacePointers: () => {},
    syncSurfaces: () => {},
    drainAudio: () => {},
    paintFrame: async () => ({ calls: 1, painted: true, spritesPainted: 0 }),
    effectiveClockMs: () => (clockMs += 33),
    pumpPeriodNow: () => 33,
    rop4LiveDrain: Object.freeze({ holdDialogue: true, holdSelect: true, holdTimed: true }),
    playSlot: 0,
    noSlotExists: false,
    enterMode,
    rop4MiniRand: () => 0,
    optionsBytes: null,
    rop4Boot: null,
    rop4Resident: null,
    menuBoot: null,
    menuBootPromise: null,
    rop4Preview: null,
    rop4Cursor: null,
    cursorSceneId: null,
    cursorFxSeen: 0,
    audioCursor: 0,
    rop4QuickSave: null,
    quickSaveDef: null,
  };
  createRop4StorageBridge(host);
  createRop4FrontendBridge(host);
  // The funnel shell only primes quicksave frame counts; the sprite-def
  // load behind the real seam is surface chrome outside this regression.
  host.quickSaveFrames = async () => ({ 1: 0, 2: 0 });
  return { host, notifications, paints };
}

/** Run one funnel entry against a fresh clone of the seeded device. */
async function runFunnel({ snapshot, patchPolicy, enterMode, funnelArgs }) {
  const { storage } = memoryStorage(snapshot);
  const made = makeHost({ storage, patchPolicy, enterMode });
  const hadLocalStorage = Object.prototype.hasOwnProperty.call(globalThis, 'localStorage');
  const priorLocalStorage = globalThis.localStorage;
  globalThis.localStorage = storage;
  try {
    await preservingFont(() => made.host.showFunnel(funnelArgs));
  } finally {
    if (hadLocalStorage) globalThis.localStorage = priorLocalStorage;
    else delete globalThis.localStorage;
  }
  return { ...made, storage };
}

async function assertContinueRestores(mode) {
  const policy = createRoP4PatchPolicy(mode, null);
  const { host, storage } = await runFunnel({
    snapshot: await seededSnapshot(),
    patchPolicy: policy,
    enterMode: 'load',
    funnelArgs: { restore: 0 },
  });
  const boot = host.rop4Boot;
  assert.ok(boot, 'Continue created a boot');
  const sess = boot.session;

  assert.equal(host.canvas.dataset.rop4SceneError, undefined,
    `Continue import must not fail${host.canvas.dataset.rop4SceneError ? `: ${host.canvas.dataset.rop4SceneError}` : ''}`);
  assert.equal(host.canvas.dataset.rop4Phase, 'game', 'Continue leaves the funnel phase');
  assert.equal(sess.mapId, SAVED_MAP, 'Continue restores the saved room');
  assert.equal(boot.currentSceneId, SAVED_MAP, 'boot scene syncs to the saved room');
  assert.notEqual(sess.wait, 'quicksave', 'Continue must not park in quicksave before the load');
  assert.equal(
    sess.effects.some((e) => e?.type === 'checkpointLoad' && e.mapId === SAVED_MAP),
    true,
    'the slot checkpoint was imported into the clean session',
  );
  assert.equal(
    sess.effects.some((e) => e?.type === 'ending' && e.endingId === HIDDEN_ENDING),
    false,
    'op111(37) must not fire on Continue',
  );
  assert.equal(get2Bit4(sess.profile.endings, TRUE_ENDING), 1, 'ending 36 stays unlocked');
  assert.equal(get2Bit4(sess.profile.endings, HIDDEN_ENDING), 0, 'hidden ending stays locked in the session');

  const storedCommon = loadRoP4Profile(storage).common;
  assert.ok(storedCommon, 'stored Common record survives Continue');
  const lanes = decodeCommon4(storedCommon);
  assert.equal(get2Bit4(lanes.endings, TRUE_ENDING), 1, 'stored Common keeps ending 36');
  assert.equal(get2Bit4(lanes.endings, HIDDEN_ENDING), 0, 'no hidden-ending bit is written on Continue');
}

test('P4-A13 Continue slot 0 (patched): restores saved map 202, hidden ending stays locked', async () => {
  await assertContinueRestores('patched');
});

test('P4-A13 Continue slot 0 (strict-original): restores saved map 202, hidden ending stays locked', async () => {
  await assertContinueRestores('strict-original');
});

test('P4-A13 guard: a real New Game still opens the hidden path to map 287', async () => {
  const policy = createRoP4PatchPolicy('patched', null);
  const { host } = await runFunnel({
    snapshot: await seededSnapshot(),
    patchPolicy: policy,
    enterMode: 'new',
    funnelArgs: { restore: false },
  });
  const boot = host.rop4Boot;
  assert.ok(boot, 'New Game created a boot');
  const sess = boot.session;

  assert.equal(host.canvas.dataset.rop4SceneError, undefined,
    `New Game funnel must not fail${host.canvas.dataset.rop4SceneError ? `: ${host.canvas.dataset.rop4SceneError}` : ''}`);
  assert.equal(host.canvas.dataset.rop4Phase, 'game', 'New Game leaves the funnel phase');
  assert.equal(sess.mapId, HIDDEN_MAP, 'New Game with ending 36 + episode 2 opens the hidden scene');
  assert.equal(boot.currentSceneId, HIDDEN_MAP, 'boot scene syncs to the hidden scene');
  assert.equal(
    sess.effects.some((e) => e?.type === 'mapEnter' && e.mapId === HIDDEN_MAP),
    true,
    'the hidden scene was entered through the funnel script',
  );
  assert.equal(get2Bit4(sess.profile.endings, TRUE_ENDING), 1, 'the returning player Common survives New Game');
  assert.equal(get2Bit4(sess.profile.endings, HIDDEN_ENDING), 0,
    'the hidden ending is not latched before its entry dialogue plays');
  assert.equal(sess.wait, 'dialogue', 'the hidden scene entry parks at its opening dialogue');
});
