/**
 * S18-V01 (round 10): Happy-end loader playtime banking vs local ranking read.
 *
 * Native evidence in libroomofprey1.arm32:
 * - GameOver_OnMsgOpen 0x3ded0..0x3dee8 reserves LoadFrame_setLoadWhat(9)
 *   without touching playtime.
 * - LoadFrame_Process 0x4d7f4..0x4d7fc calls GameOver_load 0x3e644; kind 2
 *   branches at 0x3e660..0x3e690 and calls Network_AfterHappyEnd 0x573d8 at
 *   0x3e694 before loading either sky sprite (SS_LoadSprite at 0x3e6b0/0x3e6c8).
 * - Network_AfterHappyEnd 0x573dc calls Network_ReadMyRank 0x572c8 (reading
 *   and decoding 32-byte rf at 0x572dc..0x57334) while playtime stays active;
 *   only at 0x573e4..0x573e8 does it call GameFrame_PlaytimePause(1) 0x3d6d8
 *   (sampling MC_knlCurrentTime at 0x3d714 and banking now - anchor into
 *   _lPlayTime at 0x3d718..0x3d738), then converts _lPlayTime to whole seconds
 *   at 0x57400..0x57414, sorts at 0x57418, and writes rf at 0x57420.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';
import { setSwitchEvent } from '../src/game/state.js';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { createBusyFrame } from '../src/ui/busy-frame.js';
import {
  RANK_FORMAT,
  RANK_KEY,
  RANK_VERSION,
  PACK1_NATIVE_MAX_RANK_SECONDS,
  createRankData,
  loadRank,
  recordHappyEndClear,
  storeRank,
} from '../src/storage/profile.js';
import { settle } from './helpers/s07-host.js';

const appSource = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const appAst = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });
const unwrap = (node) => (node.type === 'ExportNamedDeclaration' ? node.declaration : node);
const fnNodes = new Map(
  appAst.body
    .map(unwrap)
    .filter((node) => node?.type === 'FunctionDeclaration')
    .map((node) => [node.id.name, node]),
);
const initNodes = new Map();
function collectInitializers(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'VariableDeclarator' && ['onAppHidden', 'onAppVisible'].includes(node.id?.name)) {
    initNodes.set(node.id.name, node.init);
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(collectInitializers);
    else if (value && typeof value === 'object') collectInitializers(value);
  }
}
collectInitializers(appAst);

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));

function nativeHappyEndProbe() {
  const env = { ...process.env };
  delete env.PYTHONPATH;
  const output = execFileSync(process.execPath, ['../../scripts/run-python.mjs', 's18-happy-rank-native.py'], {
    cwd: new URL('helpers/', import.meta.url),
    env,
    encoding: 'utf8',
    timeout: 120000,
    windowsHide: true,
  });
  return JSON.parse(output);
}
const native = nativeHappyEndProbe();

function reachShippedHappyEndGameOver() {
  const session = new GameSession({
    mapsJson,
    spritesJson,
    imageDimensions: { 33: { w: 240, h: 206 } },
  });
  setSwitchEvent(session.game, 153, 1);
  session.loadMap(33);
  while (session.wait) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  session.drainEffects();
  assert.equal(session.inspect(2), true, 'Map 33 door event 2 selects happy-end function 2');
  for (let guard = 0; guard < 500 && session.wait && session.wait !== 'gameover'; guard += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  session.drainEffects();
  const snap = session.snapshot();
  assert.equal(snap.mapId, 33);
  assert.equal(snap.wait, 'gameover');
  assert.deepEqual(snap.pendingRequest, { type: 'gameover', id: 2 });
  return session;
}

function createHappyEndHost({
  pack = 1,
  initialPlaytimeMs = 59935,
  startClock = 945,
  inheritedPaused = false,
  existingBestSeconds = 90,
  rawRankEnvelope = undefined,
  readLatencyMs = 25,
  decodeLatencyMs = 0,
  writeLatencyMs = 40,
  denyGetter = false,
  denyWrite = false,
} = {}) {
  const session = reachShippedHappyEndGameOver();
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  let now = startClock;
  const backing = new Map();
  const events = [];
  const notices = [];
  const paints = [];
  let resolveSkyAssets;
  const skyAssetsPromise = new Promise((resolve) => {
    resolveSkyAssets = resolve;
  });

  const seedStorage = {
    getItem: (key) => backing.get(key) ?? null,
    setItem: (key, value) => backing.set(key, String(value)),
    removeItem: (key) => backing.delete(key),
  };
  if (rawRankEnvelope !== undefined) {
    seedStorage.setItem(RANK_KEY, rawRankEnvelope);
  } else if (existingBestSeconds !== null) {
    storeRank(seedStorage, createRankData([existingBestSeconds, existingBestSeconds, -1, -1], true));
  }

  const c = {
    session,
    lastSnap: session.snapshot(),
    request: 1,
    screen: 'game',
    appHidden: false,
    halt: false,
    paused: false,
    retainedNativePlaytimePaused: inheritedPaused,
    retainedNativePlaytimeAnchor: startClock,
    pendingCheckpointPlaytimeResume: null,
    playtimeMs: initialPlaytimeMs,
    lastTick: startClock,
    lastPlaytimeTick: startClock,
    lastMenuTick: startClock,
    gameFrame: 10,
    gameTickMs: 55,
    terminalGo: null,
    terminalCredits: null,
    terminalOccurrence: 0,
    terminalSessionToken: 0,
    terminalSessionRef: null,
    menuRepaintWanted: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    nativeTitleReturnOwnsInput: () => false,
    processNativeTitleReturn: () => false,
    requestAnimationFrame: () => {},
    gate: { isCurrent: (token) => token === c.request },
    GAME_PACK: { id: pack },
    INSPECT: false,
    PACK1_NATIVE_MAX_RANK_SECONDS,
    createNativeGameOver,
    recordHappyEndClear,
    pack1FrameDelivery: createBusyFrame(),
    pack1HostBoundary: { flush() {} },
    bgmHiddenLive: false,
    audioOwner: { snapshot: () => ({ ok: false, pending: false }), pauseBgm() {} },
    timerRun: { minutes: 10, running: true, endsAt: 601000, remainingMs: 600000 },
    pendingAppTimerResume: null,
    pendingNativeQuickSave: null,
    pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null,
    secondary: null,
    mg: null,
    sprites: new Map([
      ['s/REC0', { parsed: {} }],
      ['s/REC1', { parsed: { sequences: [{}, { frameCount: 8 }] } }],
    ]),
    resolveGameOverAssets: (kind) => {
      events.push({ op: 'sky_preflight_start', kind, t: now, paused: c.retainedNativePlaytimePaused });
      return skyAssetsPromise;
    },
    notify: (msg) => notices.push(msg),
    renderer: {},
    gameOverPlan: (display) => ({ ...display }),
    paintGameOverPlan: () => {},
    stageAndCommitTerminalPlan: (_renderer, _assets, plan, _paint, isCurrent) => {
      assert.equal(isCurrent(), true);
      paints.push({ frame: c.gameFrame, counter: plan.counter });
      return 'painted';
    },
    createTerminalReceipt: (value) => value,
    pushTerminalReceipt: () => {},
    syncChrome: () => {},
    drainGameOverCompletion: () => {},
    retryGameOverOwner: () => {
      throw new Error('Unexpected retry');
    },
    Date: { now: () => now },
    performance: { now: () => now },
  };

  const storageImpl = {
    getItem(key) {
      events.push({ op: 'read', key, t: now, paused: c.retainedNativePlaytimePaused });
      now += readLatencyMs;
      const raw = backing.get(key) ?? null;
      if (raw !== null && decodeLatencyMs > 0 && key === RANK_KEY) {
        let decoded = false;
        const coerce = () => {
          if (!decoded) {
            decoded = true;
            events.push({ op: 'decode', t: now, paused: c.retainedNativePlaytimePaused });
            now += decodeLatencyMs;
          }
          return raw;
        };
        return {
          toString: coerce,
          [Symbol.toPrimitive]: coerce,
        };
      }
      return raw;
    },
    setItem(key, value) {
      events.push({ op: 'write', key, t: now, paused: c.retainedNativePlaytimePaused });
      if (denyWrite) {
        now += writeLatencyMs;
        throw new Error('quota exhausted');
      }
      backing.set(key, String(value));
      now += writeLatencyMs;
    },
    removeItem(key) {
      backing.delete(key);
    },
  };

  Object.defineProperty(c, 'localStorage', {
    configurable: true,
    enumerable: true,
    get() {
      if (denyGetter) {
        events.push({ op: 'denied_getter', t: now, paused: c.retainedNativePlaytimePaused });
        now += readLatencyMs;
        throw new Error('storage denied');
      }
      return storageImpl;
    },
  });

  vm.createContext(c);

  for (const name of [
    'createPaintOwner',
    'terminalNoteSessionRef',
    'destroyTerminalGo',
    'destroyTerminalCredits',
    'ensureGameOverOwner',
    'nextTickAnchor',
    'stepGameOverOwner',
    'frameLoop',
    'renderGame',
    'gameTouchClock',
    'pauseTimer',
    'resumeTimer',
    'shouldResumeTimer',
    'pauseTimerForAppHide',
    'resumeTimerAfterAppShow',
    'onAppHidden',
    'onAppVisible',
  ]) {
    const node = fnNodes.get(name);
    assert.ok(node, `missing host function ${name}`);
    vm.runInContext(appSource.slice(node.start, node.end), c);
  }
  for (const [name, prop] of [
    ['onAppHidden', 'installedHide'],
    ['onAppVisible', 'installedShow'],
  ]) {
    const node = initNodes.get(name);
    assert.ok(node, `missing initializer ${name}`);
    c[prop] = vm.runInContext(`(${appSource.slice(node.start, node.end)})`, c);
  }
  c.paintOwner = c.createPaintOwner();
  c.rankOwner = vm.runInContext('globalThis', c);

  return {
    c,
    backing,
    seedStorage,
    events,
    notices,
    paints,
    now: () => now,
    setClock(next) {
      now = next;
    },
    frame(time) {
      now = time;
      c.frameLoop(time);
    },
    hide(time) {
      now = time;
      c.installedHide();
      c.onAppHidden();
    },
    show(time) {
      now = time;
      c.installedShow();
      c.onAppVisible();
    },
    finishSkyDecode(skyDecodeLatencyMs = 400) {
      now += skyDecodeLatencyMs;
      resolveSkyAssets({});
    },
  };
}

test('S18-V01: happy-end loader banks/pauses playtime after reading rankings, excludes write/sky-art, and keeps S17-01 pause across Hide/Show', async () => {
  // Confirm APK Unicorn baseline first: 59990 ms + 25 ms rf read = 60015 ms -> 60 s.
  assert.equal(native.existingRank.playtimeMs, 60015);
  assert.equal(native.existingRank.paused, 1);
  assert.deepEqual(native.existingRank.ramRecords, [60, 60, 90, -1]);
  assert.deepEqual(native.existingRank.diskRecords, [60, 60, 90, -1]);
  assert.deepEqual(native.existingRank.events.slice(0, 3), [
    { op: 'read', t: 1000, paused: 0 },
    { op: 'clock', t: 1025 },
    { op: 'write', t: 1025, paused: 1 },
  ]);

  const h = createHappyEndHost({
    initialPlaytimeMs: 59935,
    startClock: 945,
    existingBestSeconds: 90,
    readLatencyMs: 25,
    writeLatencyMs: 40,
  });

  // GameOver_OnMsgOpen 0x3ded0 reservation frame: playtime remains running, no rank read/write yet.
  await h.c.renderGame(h.c.request, null, true);
  assert.equal(h.c.retainedNativePlaytimePaused, false);
  assert.equal(h.events.filter((e) => e.op === 'read' || e.op === 'write').length, 0);

  // Due loader9 Process at t=1000: 59935 + (1000 - 945) = 59990 ms at loader entry,
  // + 25 ms ranking read = 60015 ms banked -> 60 s ranked; +40 ms write excluded.
  h.frame(1000);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  assert.equal(h.c.playtimeMs, native.existingRank.playtimeMs);
  assert.deepEqual(
    h.events.filter((e) => e.op === 'read' || e.op === 'write'),
    [
      { op: 'read', key: RANK_KEY, t: 1000, paused: false },
      { op: 'write', key: RANK_KEY, t: 1025, paused: true },
    ],
  );
  assert.deepEqual(loadRank(h.seedStorage).records, native.existingRank.diskRecords);
  assert.deepEqual(
    loadRank(h.seedStorage, { retainNativeRank: true, nativeRankOwner: h.c.rankOwner }).records,
    native.existingRank.ramRecords,
  );

  // Sky-art decode (+400 ms) resolves after pause and is excluded from playtimeMs.
  h.finishSkyDecode(400);
  await settle();
  assert.equal(h.paints.length, 1);
  assert.equal(h.c.playtimeMs, 60015);
  assert.equal(h.c.retainedNativePlaytimePaused, true);

  // S17-01 / ROP1-B65 / ROP1-B80: stays paused across GO2 sky and credits Hide/Show.
  h.hide(2000);
  h.frame(3000);
  h.show(4000);
  h.frame(5000);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  assert.equal(h.c.playtimeMs, 60015);

  h.c.lastSnap.wait = 'credits';
  h.c.lastSnap.pendingRequest = { type: 'credits' };
  h.c.paintOwner.busy = () => true;
  h.hide(6000);
  h.frame(7000);
  h.show(8000);
  h.frame(9000);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  assert.equal(h.c.playtimeMs, 60015);
  assert.deepEqual(h.notices, []);
});

test('S18-V01: ranking decode time inside Network_ReadMyRank is also included before PlaytimePause', () => {
  // 59980 ms at entry + 15 ms storage read (59995 ms < 60 s) + 10 ms decode = 60005 ms -> 60 s.
  const h = createHappyEndHost({
    initialPlaytimeMs: 59980,
    startClock: 1000,
    existingBestSeconds: 90,
    readLatencyMs: 15,
    decodeLatencyMs: 10,
    writeLatencyMs: 30,
  });
  const owner = h.c.ensureGameOverOwner({ loaderProcess: true });
  assert.ok(owner);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  assert.equal(h.c.playtimeMs, 60005);
  assert.deepEqual(
    h.events.filter((e) => e.op === 'read' || e.op === 'decode' || e.op === 'write'),
    [
      { op: 'read', key: RANK_KEY, t: 1000, paused: false },
      { op: 'decode', t: 1015, paused: false },
      { op: 'write', key: RANK_KEY, t: 1025, paused: true },
    ],
  );
  assert.deepEqual(loadRank(h.seedStorage).records, [60, 60, 90, -1]);
});

test('S18-V01: missing rf, denied/failed storage, inherited pause, ROP1-B52 and Packs 2-6 stay faithful', () => {
  // Missing rf (first clear): matches Unicorn missingRank (59990 + 25 = 60015 -> [60, 60, -1, -1]).
  assert.equal(native.missingRank.playtimeMs, 60015);
  assert.deepEqual(native.missingRank.diskRecords, [60, 60, -1, -1]);
  const missing = createHappyEndHost({
    initialPlaytimeMs: 59990,
    startClock: 1000,
    existingBestSeconds: null,
    readLatencyMs: 25,
    writeLatencyMs: 40,
  });
  missing.c.ensureGameOverOwner({ loaderProcess: true });
  assert.equal(missing.c.playtimeMs, 60015);
  assert.equal(missing.c.retainedNativePlaytimePaused, true);
  assert.deepEqual(loadRank(missing.seedStorage).records, [60, 60, -1, -1]);

  // Denied localStorage getter (+25 ms) + ROP1-B57: still banks 60015 ms, pauses, publishes RAM, keeps existence false.
  const denied = createHappyEndHost({
    initialPlaytimeMs: 59990,
    startClock: 1000,
    existingBestSeconds: null,
    readLatencyMs: 25,
    denyGetter: true,
  });
  denied.c.ensureGameOverOwner({ loaderProcess: true });
  assert.equal(denied.c.playtimeMs, 60015);
  assert.equal(denied.c.retainedNativePlaytimePaused, true);
  const deniedRam = loadRank(null, { retainNativeRank: true, nativeRankOwner: denied.c.rankOwner });
  assert.deepEqual(deniedRam.records, [60, 60, -1, -1]);
  assert.equal(deniedRam.isRankFileExist, false);
  // S15-V01 (round 28): the APK happy-end rank write (Network_WriteMyRank
  // 0x57238) ignores a failed write silently, so the port puts nothing in
  // #status (the error goes to the developer console only).
  assert.equal(denied.notices.length, 0);

  // Inherited pause=1: GameFrame_PlaytimePause(1) 0x3d6f0..0x3d6f8 keeps 59990 ms -> 59 s.
  assert.equal(native.inheritedPaused.playtimeMs, 59990);
  assert.deepEqual(native.inheritedPaused.diskRecords, [59, 59, 90, -1]);
  const paused = createHappyEndHost({
    initialPlaytimeMs: 59990,
    startClock: 1000,
    inheritedPaused: true,
    existingBestSeconds: 90,
    readLatencyMs: 25,
    writeLatencyMs: 40,
  });
  paused.c.ensureGameOverOwner({ loaderProcess: true });
  assert.equal(paused.c.playtimeMs, 59990);
  assert.equal(paused.c.retainedNativePlaytimePaused, true);
  assert.deepEqual(loadRank(paused.seedStorage).records, [59, 59, 90, -1]);

  // Approved ROP1-B52: nonnegative safe elapsed time past 2^31 - 1 ms + 25 ms read crosses 2147484 s cleanly.
  // Approved ROP1-B239 (S15-06): the stored clear record is capped at 359999 s.
  const b52 = createHappyEndHost({
    initialPlaytimeMs: 2147483990,
    startClock: 1000,
    existingBestSeconds: null,
    readLatencyMs: 25,
    writeLatencyMs: 10,
  });
  b52.c.ensureGameOverOwner({ loaderProcess: true });
  assert.equal(b52.c.playtimeMs, 2147484015);
  assert.deepEqual(loadRank(b52.seedStorage).records,
    [PACK1_NATIVE_MAX_RANK_SECONDS, PACK1_NATIVE_MAX_RANK_SECONDS, -1, -1]);

  // Packs 2-6 GO2 remain completely untouched.
  for (const pack of [2, 3, 4, 5, 6]) {
    const other = createHappyEndHost({ pack, initialPlaytimeMs: 59990, startClock: 1000, existingBestSeconds: null });
    other.c.ensureGameOverOwner({ loaderProcess: true });
    assert.equal(other.events.filter((e) => e.op === 'read' || e.op === 'write').length, 0);
    assert.equal(other.c.playtimeMs, 59990);
  }
});

test('S18-V01: corrupt/incompatible rank envelopes and failed repair writes do not write before pause or inflate ranked playtime', async () => {
  // Native Network_ReadMyRank 0x572c8 -> UM_FileRead 0x5e60c -> MX_sdLoadData 0x2bc0c:
  // unreadable/corrupt rf returns < 0 (0x2bc48..0x2bc4c -> -1102) and branches to
  // 0x57374..0x57394 without calling Network_WriteMyRank (0x57238). Network_AfterHappyEnd
  // then pauses/banks at 0x573e8 (59950 + 10 = 59960 ms -> 59 s) and writes once at 0x57420.
  assert.equal(native.corruptRank.playtimeMs, 59960);
  assert.equal(native.corruptRank.paused, 1);
  assert.deepEqual(native.corruptRank.ramRecords, [59, 59, -1, -1]);
  assert.deepEqual(native.corruptRank.diskRecords, [59, 59, -1, -1]);
  assert.deepEqual(native.corruptRank.events.slice(0, 3), [
    { op: 'read', t: 1000, paused: 0 },
    { op: 'clock', t: 1010 },
    { op: 'write', t: 1010, paused: 1 },
  ]);
  assert.equal(native.corruptRankFailedWrite.playtimeMs, 59960);
  assert.equal(native.corruptRankFailedWrite.paused, 1);
  assert.deepEqual(native.corruptRankFailedWrite.ramRecords, [59, 59, -1, -1]);
  assert.deepEqual(native.corruptRankFailedWrite.events.slice(0, 3), [
    { op: 'read', t: 1000, paused: 0 },
    { op: 'clock', t: 1010 },
    { op: 'write', t: 1010, paused: 1 },
  ]);

  // Full reservation + due frameLoop loader9 path with corrupt JSON:
  // 59895 + (1000 - 945) = 59950 ms at loader entry + 10 ms read = 59960 ms -> 59 s;
  // +40 ms write runs only once, after pause.
  const framed = createHappyEndHost({
    initialPlaytimeMs: 59895,
    startClock: 945,
    rawRankEnvelope: '{corrupt',
    readLatencyMs: 10,
    writeLatencyMs: 40,
  });
  await framed.c.renderGame(framed.c.request, null, true);
  assert.equal(framed.c.retainedNativePlaytimePaused, false);
  assert.equal(framed.events.filter((e) => e.op === 'read' || e.op === 'write').length, 0);

  framed.frame(1000);
  assert.equal(framed.c.playtimeMs, 59960);
  assert.equal(framed.c.retainedNativePlaytimePaused, true);
  assert.deepEqual(
    framed.events.filter((e) => e.op === 'read' || e.op === 'write'),
    [
      { op: 'read', key: RANK_KEY, t: 1000, paused: false },
      { op: 'write', key: RANK_KEY, t: 1010, paused: true },
    ],
  );
  assert.deepEqual(loadRank(framed.seedStorage).records, [59, 59, -1, -1]);
  assert.deepEqual(
    loadRank(framed.seedStorage, { retainNativeRank: true, nativeRankOwner: framed.c.rankOwner }).records,
    [59, 59, -1, -1],
  );

  const badEnvelopes = [
    '{broken-json',
    'null',
    '42',
    '[1,2,3,4]',
    JSON.stringify({ format: 'legacy-rank-v0', version: RANK_VERSION, isRankFileExist: true, records: [90, 90, -1, -1] }),
    JSON.stringify({ format: RANK_FORMAT, version: 999, isRankFileExist: true, records: [90, 90, -1, -1] }),
    JSON.stringify({ format: RANK_FORMAT, version: RANK_VERSION, isRankFileExist: true, records: ['bad'] }),
  ];

  for (const rawRankEnvelope of badEnvelopes) {
    const okWrite = createHappyEndHost({
      initialPlaytimeMs: 59950,
      startClock: 1000,
      rawRankEnvelope,
      readLatencyMs: 10,
      writeLatencyMs: 40,
    });
    okWrite.c.ensureGameOverOwner({ loaderProcess: true });
    assert.equal(okWrite.c.playtimeMs, 59960, `banked ms for ${rawRankEnvelope}`);
    assert.equal(okWrite.c.retainedNativePlaytimePaused, true);
    assert.deepEqual(
      okWrite.events.filter((e) => e.op === 'read' || e.op === 'write'),
      [
        { op: 'read', key: RANK_KEY, t: 1000, paused: false },
        { op: 'write', key: RANK_KEY, t: 1010, paused: true },
      ],
      `no repair write before pause for ${rawRankEnvelope}`,
    );
    assert.deepEqual(loadRank(okWrite.seedStorage).records, [59, 59, -1, -1]);

    // Failed write (+40 ms throw) on corrupt/incompatible envelopes must also not run before pause.
    const failedWrite = createHappyEndHost({
      initialPlaytimeMs: 59950,
      startClock: 1000,
      rawRankEnvelope,
      readLatencyMs: 10,
      writeLatencyMs: 40,
      denyWrite: true,
    });
    failedWrite.c.ensureGameOverOwner({ loaderProcess: true });
    assert.equal(failedWrite.c.playtimeMs, 59960, `failed-write banked ms for ${rawRankEnvelope}`);
    assert.equal(failedWrite.c.retainedNativePlaytimePaused, true);
    assert.deepEqual(
      failedWrite.events.filter((e) => e.op === 'read' || e.op === 'write'),
      [
        { op: 'read', key: RANK_KEY, t: 1000, paused: false },
        { op: 'write', key: RANK_KEY, t: 1010, paused: true },
      ],
      `only post-pause write attempted for ${rawRankEnvelope}`,
    );
    const ram = loadRank(null, { retainNativeRank: true, nativeRankOwner: failedWrite.c.rankOwner });
    assert.deepEqual(ram.records, [59, 59, -1, -1]);
    assert.equal(ram.isRankFileExist, false);
    // S15-V01 (round 28): a failed rank write emits no status notice.
    assert.equal(failedWrite.notices.length, 0);
  }

  // Non-happy-end loadRank callers (direct and title ranking reload) still self-heal corrupt envelopes.
  for (const raw of ['{broken-json', JSON.stringify({ format: 'other', version: 999, records: [1, 2, 3, 4] })]) {
    const data = new Map([[RANK_KEY, raw]]);
    let writes = 0;
    const storage = {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => { writes += 1; data.set(key, String(value)); },
      removeItem: (key) => data.delete(key),
    };
    const direct = loadRank(storage);
    assert.deepEqual(direct.records, [-1, -1, -1, -1]);
    assert.equal(direct.isRankFileExist, false);
    assert.equal(writes, 1);
    assert.equal(JSON.parse(data.get(RANK_KEY)).format, RANK_FORMAT);

    data.set(RANK_KEY, raw);
    const owner = {};
    const retained = loadRank(() => storage, { retainNativeRank: true, reload: true, nativeRankOwner: owner });
    assert.deepEqual(retained.records, [-1, -1, -1, -1]);
    assert.equal(writes, 2);
  }

  // Direct recordHappyEndClear callers with samplePlaytimeMs also exclude repair writes before pause.
  for (const nativeRankSlots of [true, false]) {
    let clock = 1000;
    let paused = false;
    const ops = [];
    const data = new Map([[RANK_KEY, '{corrupt']]);
    const storage = {
      getItem: (key) => {
        ops.push({ op: 'read', t: clock, paused });
        clock += 10;
        return data.get(key) ?? null;
      },
      setItem: (key, value) => {
        ops.push({ op: 'write', t: clock, paused });
        clock += 40;
        data.set(key, String(value));
      },
      removeItem: (key) => data.delete(key),
    };
    let banked = 59950;
    const updated = recordHappyEndClear(storage, banked, {
      nativeRankSlots,
      maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS,
      samplePlaytimeMs: () => {
        banked += clock - 1000;
        paused = true;
        return banked;
      },
    });
    assert.equal(banked, 59960);
    assert.deepEqual(updated.records, [59, 59, -1, -1]);
    assert.deepEqual(ops, [
      { op: 'read', t: 1000, paused: false },
      { op: 'write', t: 1010, paused: true },
    ]);
  }
});
