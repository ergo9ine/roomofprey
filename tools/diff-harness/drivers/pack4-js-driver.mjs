// Pack 4 (Room of Prey 4) independent product-JS differential driver.
//
// Pure-Node counterpart of `tools/diff-harness/pack4_adapter.py` (ARM32):
// boots a fresh real `RoP4GameSession` from the staged assets in
// `public/assets4/` (via the genuine product loaders, never stubs), then
// replays the fuzzer action vocabulary (`rng_sync` / `tick` / `key` /
// `key_down` / `key_up` / `pointer` / `read`) under the
// `tools/diff-harness/fuzzer.mjs` episode-factory contract and emits the
// adapter observation schema on every step.
//
// Semantic mapping to the ARM32 state vector (see `read_state()` there):
// - `frameNo` mirrors the adapter step counter (incremented by tick / key /
//   key_down / key_up / pointer, never by rng_sync / read).
// - `eventWaitOpcode` is the TickMovie latch halfword (+0xc8): the session
//   latch (`latch4`, stored on every dispatch by `execute`), -1 before the
//   first dispatch.
// - `eventBoxState` is the text-box id halfword (+0x32a, -1 = no box): the
//   live dialogue / plate / popup `textId`, else -1.
// - `skip` is the +0x7c5 fast-forward byte (0/1).
// - `rngSeedWord` is the UM_Rand `_cVar[0]` LCG word, advanced by the
//   session's own rand draws (`session.rng4` recorder below).
// The native-only fields (`frameVtable`, `gameDataHead`, `gameDataSha256`
// over the 0x1940-byte GameData struct) have no JS equivalent and are NOT
// fabricated; `state.extra.stateSha256` is a JS-side bank digest instead.
//
// No Chromium, no Unicorn, no DOM: staged JSON + the product VM only.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { ROP4_PACK } from '../../../src/game/packs/rop4-pack.js';
import { buildObjectTables4 } from '../../../src/packs/rop4/domain/object-state.js';
import { loadRoP4Scenario } from '../../../src/packs/rop4/domain/scenario.js';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';
import { createRoP4PatchPolicy } from '../../../src/packs/rop4/domain/patches/policy.js';
import { loadRoP4Content } from '../../../src/packs/rop4/domain/data/catalogs.js';
import { loadRoP4TextBanks } from '../../../src/packs/rop4/domain/data/text-banks.js';

export const PACK4_SCREEN_WIDTH = 400;
export const PACK4_SCREEN_HEIGHT = 240;
export const PACK4_STEP_MS = 33;

const CLOCK_BASE_MS = 1700000000000;
const SYSTEM_VALUE_BASE = 172;
const BANK_COUNT = 311;
const UM_RAND_MULT = 0x41c64e6d;
const UM_RAND_INC = 0x3039;
const SKIP_KEY_CODE = 0x40000;
const OK_KEY_CODE = 0x10;

function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex');
}

function toS16(value) {
  const v = Number.isInteger(value) ? value & 0xffff : 0xffff;
  return v > 32767 ? v - 65536 : v;
}

function truncInt(value, what) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw new TypeError(`pack4-js-driver: ${what} must be a finite number, got ${String(value)}`);
  }
  return Math.trunc(n);
}

async function readJsonFile(path, what) {
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    const code = error?.code ?? error?.message ?? 'unknown error';
    throw new Error(`pack4-js-driver: cannot read staged ${what} at ${path} (${code})`, { cause: error });
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`pack4-js-driver: staged ${what} at ${path} is not valid JSON (${error.message})`, { cause: error });
  }
}

function mapFileIdOfEntry(entry) {
  const match = /^df(\d+)_0$/.exec(entry?.name ?? '');
  if (!match) {
    throw new Error(`pack4-js-driver: staged maps.json entry has non-A-band name ${String(entry?.name)}`);
  }
  return Number(match[1]);
}

// Mirrors boot.js buildVmMaps: 172 scenes (ids 0..171) + 139 Band-C system
// banks (op80 values 172..310, asset = 172 + value), contiguous 0..310.
function buildVmMaps(scenario, mapsJson) {
  if (!Array.isArray(mapsJson?.maps)) {
    throw new Error('pack4-js-driver: staged maps.json has no maps array');
  }
  const mapsByFile = new Map();
  for (const entry of mapsJson.maps) {
    const id = mapFileIdOfEntry(entry);
    if (mapsByFile.has(id)) throw new Error(`pack4-js-driver: duplicate staged map file ${id}`);
    mapsByFile.set(id, entry.map);
  }
  const objectsOf = (record) => {
    const decoded = mapsByFile.get(record.header?.mapFile);
    if (!decoded) {
      throw new Error(`pack4-js-driver: staged map file ${record.header?.mapFile} absent from maps.json`);
    }
    return buildObjectTables4(decoded);
  };
  const toVmMap = (record, id) => ({
    id,
    imageId: 0,
    entry: record.header?.entry,
    mapFile: record.header?.mapFile,
    bg: record.header?.bg,
    objects: objectsOf(record),
    doors: [],
    functions: record.functions,
    conditions: record.conditions,
    strings: record.strings,
  });
  const vmMaps = [];
  for (const record of scenario.byScene.values()) vmMaps.push(toVmMap(record, record.id));
  for (const bank of scenario.bySystem.values()) {
    if (!Number.isInteger(bank.assetId) || bank.assetId < 344 || bank.assetId > 482) {
      throw new RangeError(`pack4-js-driver: system asset ${String(bank.assetId)} outside band C 344..482`);
    }
    vmMaps.push(toVmMap(bank, bank.assetId - SYSTEM_VALUE_BASE));
  }
  vmMaps.sort((a, b) => a.id - b.id);
  if (vmMaps.length !== BANK_COUNT || vmMaps[0]?.id !== 0 || vmMaps[vmMaps.length - 1]?.id !== BANK_COUNT - 1) {
    throw new Error(`pack4-js-driver: joined ${vmMaps.length} banks, want the contiguous 0..${BANK_COUNT - 1} space`);
  }
  return vmMaps;
}

const stagedAssetCache = new Map();

/** Load + validate the staged pack-4 JSON set through the genuine product
 *  loaders (mirrors boot.js: scenario join, catalogs, text banks). Cached
 *  per assets directory: the loaders' outputs are treated as read-only. */
async function loadStagedAssets(root) {
  const assetsDir = join(root, 'public', 'assets4');
  const cached = stagedAssetCache.get(assetsDir);
  if (cached) return cached;
  const loading = (async () => {
    const [scenarioJson, mapsJson, contentJson, textbanksJson] = await Promise.all([
      readJsonFile(join(assetsDir, 'scenario.json'), 'scenario.json'),
      readJsonFile(join(assetsDir, 'maps.json'), 'maps.json'),
      readJsonFile(join(assetsDir, 'content.json'), 'content.json'),
      readJsonFile(join(assetsDir, 'textbanks.json'), 'textbanks.json'),
    ]);
    const scenario = loadRoP4Scenario(scenarioJson);
    const content = loadRoP4Content(contentJson);
    const textbanks = loadRoP4TextBanks(textbanksJson);
    return { scenario, content, textbanks, vmMaps: buildVmMaps(scenario, mapsJson) };
  })();
  stagedAssetCache.set(assetsDir, loading);
  try {
    return await loading;
  } catch (error) {
    stagedAssetCache.delete(assetsDir);
    throw error;
  }
}

/** UM_Rand tracker mirroring the guest sync semantics (see
 *  elf_arm32_guest.configure_rng_sync / attach_um_rand_sync): native mode
 *  runs the shipped LCG (`seed*0x41c64e6d+0x3039`, top halfword modulo the
 *  span); inject mode consumes the queued raw stream first, then the same
 *  LCG masked to 15 bits. Digests use the adapter's exact pack formulas. */
function createRngTracker(initialSeed = 1, nativeInitialWord = CLOCK_BASE_MS >>> 0) {
  const seedWord = truncInt(initialSeed ?? 1, 'seed') >>> 0;
  const tracker = {
    mode: 'native',
    total: 0,
    stepCalls: [],
    nativeWord: truncInt(nativeInitialWord, 'nativeInitialWord') >>> 0,
    injectState: seedWord,
    queue: [],
  };
  const lcg = (word) => (Math.imul(word, UM_RAND_MULT) + UM_RAND_INC) >>> 0;
  tracker.configure = (act = {}) => {
    const mode = act.mode ?? 'inject';
    if (mode !== 'native' && mode !== 'inject') {
      throw new RangeError(`pack4-js-driver: unsupported rng_sync mode '${mode}'`);
    }
    tracker.mode = mode;
    if (act.seed !== null && act.seed !== undefined) {
      const seed = truncInt(act.seed, 'rng_sync seed') >>> 0;
      tracker.nativeWord = seed;
      tracker.injectState = seed;
    }
    tracker.queue = Array.isArray(act.sequence)
      ? act.sequence.map((v) => truncInt(v, 'rng_sync sequence value') & 0x7fffffff)
      : [];
  };
  const nextInjectRaw = () => {
    if (tracker.queue.length > 0) return tracker.queue.shift();
    tracker.injectState = lcg(tracker.injectState);
    return (tracker.injectState >>> 16) & 0x7fff;
  };
  tracker.rand = (lo, hi) => {
    tracker.total += 1;
    const span = hi - lo + 1;
    let value;
    if (tracker.mode === 'inject') {
      const raw = nextInjectRaw();
      value = span > 0 ? lo + (raw % span) : lo;
    } else {
      tracker.nativeWord = lcg(tracker.nativeWord);
      const raw = tracker.nativeWord >>> 16;
      value = span > 0 ? lo + (raw % span) : lo;
    }
    tracker.stepCalls.push({ seq: tracker.total, lo, hi, value });
    return value;
  };
  tracker.drainCalls = () => {
    const calls = tracker.stepCalls;
    tracker.stepCalls = [];
    return calls;
  };
  tracker.digest = () => {
    if (tracker.mode === 'inject') {
      const buf = Buffer.alloc(8);
      buf.writeUInt32LE(tracker.injectState >>> 0, 0);
      buf.writeUInt32LE(tracker.total >>> 0, 4);
      return sha256Hex(buf);
    }
    const buf = Buffer.alloc(4);
    buf.writeUInt32LE(tracker.nativeWord >>> 0, 0);
    return sha256Hex(buf);
  };
  return tracker;
}

/** MX storage recorder (guest entry shapes: read/write/delete). Keeps the
 *  last payload per name so a mode-6 quicksave load can observe existence. */
function createStorageRecorder() {
  const data = new Map();
  let pending = [];
  return {
    read(name, size = 0) {
      const exists = data.has(name);
      pending.push({ op: 'read', name, size, exists });
      return exists ? data.get(name) : null;
    },
    write(name, payload) {
      const text = String(payload ?? '');
      const bytes = Buffer.from(text, 'utf8');
      data.set(name, text);
      pending.push({ op: 'write', name, size: bytes.length, sha256: sha256Hex(bytes) });
    },
    drain() {
      const entries = pending;
      pending = [];
      return entries;
    },
  };
}

/** Project VM sound/profile effects onto the ARM ledger vocabulary
 *  (SoundMgr ops from pack4_adapter.SOUND_LEDGER_SPECS). Argument detail
 *  beyond the ids the VM itself banks is best-effort — see header caveats. */
function audioEntriesFromEffects(effects, storage) {
  const out = [];
  for (const effect of effects) {
    if (!effect || typeof effect !== 'object') continue;
    if (effect.type === 'sound') {
      out.push({ op: 'play', args: [(effect.soundId | 0), -1, 0] });
    } else if (effect.type === 'soundStop') {
      out.push({ op: 'stop', args: [] });
    } else if (effect.type === 'bgm') {
      if (effect.mode === 'stop') out.push({ op: 'stop_bgm', args: [] });
      else out.push({ op: 'play_bgm', args: [(effect.bgmId | 0), 0] });
    } else if (effect.type === 'profileSave') {
      storage.write(ROP4_PACK.storage.profileKey, JSON.stringify({ endings: effect.endings ?? [] }));
    }
  }
  return out;
}

/**
 * Boot one independent Pack 4 episode driver.
 * @param {{ root?: string, pack?: number, mode?: string, entry?: string,
 *           seed?: number, includeFb?: boolean }} [options]
 * @returns {Promise<{ step: Function, readState: Function, close: Function }>}
 */
export async function createEpisodeDriver({
  root,
  pack = 4,
  mode = 'strict-original',
  entry = 'newgame',
  seed = 1,
  includeFb = false,
} = {}) {
  void includeFb; // pure-Node lane carries no framebuffer; draws stay []
  if (pack !== 4) throw new RangeError(`pack4-js-driver: pack must be 4, got ${pack}`);
  if (entry !== 'newgame' && entry !== 'title') {
    throw new RangeError(`pack4-js-driver: entry must be 'newgame' or 'title', got '${entry}'`);
  }
  const assets = await loadStagedAssets(resolve(root ?? process.cwd()));

  const patchStep = [];
  // Positional-extra factory style: (mode, overrides, { onPatchFired }).
  const policy = createRoP4PatchPolicy(mode, null, {
    onPatchFired: (event) => { patchStep.push(event); },
  });
  const rng = createRngTracker(seed);
  const storage = createStorageRecorder();
  let audioStep = [];
  const session = new RoP4GameSession({
    maps: assets.vmMaps,
    sprites: [],
    imageDimensions: new Map(),
    gamePack: ROP4_PACK,
    clearCount: 0,
    patchPolicy: policy,
    vibrate: (ms) => { audioStep.push({ op: 'vibrate', args: [truncInt(ms, 'vibrate ms')] }); },
  });
  session.rng4 = (lo, hi) => rng.rand(lo, hi);
  session.hostQuickSave4 = true; // product host parks op23/op42/op111 at the QuickSave frame
  let clockMs = CLOCK_BASE_MS;
  let frameMs = PACK4_STEP_MS;
  let stepCount = 0;
  let closed = false;

  function drainArtifacts() {
    const effects = session.drainEffects();
    const audio = [...audioStep, ...audioEntriesFromEffects(effects, storage)];
    audioStep = [];
    return {
      audio,
      storage: storage.drain(),
      rngCalls: rng.drainCalls(),
      patchFired: patchStep.splice(0, patchStep.length),
    };
  }

  function settleBoot() {
    drainArtifacts(); // ARM boot drains its channels and discards them; mirror that.
  }

  function advanceClock(act) {
    const dt = act.dt_ms ?? act.dtMs;
    if (dt !== null && dt !== undefined) {
      frameMs = truncInt(dt, 'dt_ms');
      if (frameMs < 0) throw new RangeError(`pack4-js-driver: dt_ms must be >= 0, got ${frameMs}`);
    }
    clockMs += frameMs;
  }

  function tickSession() {
    if (session.mapId !== null && session.mapId !== undefined) session.tick(clockMs);
  }

  function resolveQuickSaveSeam() {
    const qsMode = session.quickSave4?.mode ?? 0;
    if (qsMode === 6) {
      storage.read(`quicksave:${qsMode}`);
      session.resolveQuickSave4({ record: null });
      return;
    }
    session.resolveQuickSave4();
    let payload;
    try {
      payload = JSON.stringify(session.exportRoP4Checkpoint());
    } catch { /* expected: checkpoint export needs an idle room; the mode receipt still records the write */
      payload = JSON.stringify({ mode: qsMode, mapId: session.mapId });
    }
    storage.write(`quicksave:${qsMode}`, payload);
  }

  // Key press seam: skip key raises +0x7c5, QTE keys go to the live QTE.
  // Dialogue/popup/cutin advance on release (product keyup routing).
  function pressSeam(code) {
    if (code === SKIP_KEY_CODE) {
      session.setSkipEvent(true);
      return;
    }
    if (session.wait === 'qte' && typeof session.qte?.keyPressed === 'function') {
      session.qte.keyPressed(code);
    }
  }

  function releaseSeam(code) {
    if (code === SKIP_KEY_CODE) {
      session.setSkipEvent(false);
      return;
    }
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'cutin') session.cutinKey4();
    else if (session.wait === 'quicksave') resolveQuickSaveSeam();
    else if (session.wait === 'qte' && typeof session.qte?.keyReleased === 'function') session.qte.keyReleased(code);
  }

  function setCursor(x, y) {
    const cursor = session.game?.cursor;
    if (cursor && typeof cursor === 'object') {
      cursor.x = x;
      cursor.y = y;
    }
  }

  function pointerAction(act) {
    const sub = act.action ?? 'tap';
    const x = truncInt(act.x ?? 200, 'pointer x');
    const y = truncInt(act.y ?? 120, 'pointer y');
    setCursor(x, y);
    if (sub === 'press' || sub === 'drag') return;
    if (sub === 'release') {
      const inside = x >= 0 && x < PACK4_SCREEN_WIDTH && y >= 0 && y < PACK4_SCREEN_HEIGHT;
      if (inside) releaseSeam(OK_KEY_CODE);
      return;
    }
    // Tap (adapter else-arm): press, one update, release as OK key.
    pressSeam(OK_KEY_CODE);
    advanceClock(act);
    tickSession();
    releaseSeam(OK_KEY_CODE);
  }

  function boxStateId() {
    const box = session.dialogue ?? session.plate4 ?? session.popup ?? null;
    return Number.isInteger(box?.textId) ? toS16(box.textId) : -1;
  }

  function stateDigest(snap, latch, boxId) {
    const payload = JSON.stringify([
      snap.mapId, latch, boxId, session.skipping === true ? 1 : 0,
      snap.switches, snap.inventory, snap.useData, snap.edgeMap,
      session.game?.heroChar ?? 0, snap.clearCount,
    ]);
    return sha256Hex(payload);
  }

  function readState() {
    const snap = session.snapshot();
    const latch = Number.isInteger(session.latch4) ? toS16(session.latch4) : -1;
    const boxId = boxStateId();
    const cursor = session.game?.cursor ?? {};
    return {
      frameNo: stepCount,
      eventWaitOpcode: latch,
      eventBoxState: boxId,
      skip: session.skipping === true ? 1 : 0,
      rngSeedWord: rng.nativeWord >>> 0,
      mapId: session.mapId ?? null,
      cursor: {
        x: Number.isFinite(cursor.x) ? Math.trunc(cursor.x) : 0,
        y: Number.isFinite(cursor.y) ? Math.trunc(cursor.y) : 0,
      },
      extra: {
        wait: session.wait ?? snap.wait ?? null,
        funcId: snap.funcId ?? null,
        queueLength: snap.queue?.length ?? 0,
        error: snap.error?.message ?? null,
        stateSha256: stateDigest(snap, latch, boxId),
      },
    };
  }

  function buildObservation(artifacts) {
    return {
      pack: 4,
      step: stepCount,
      clock_ms: clockMs,
      state: readState(),
      ledgers: entry === 'newgame' ? { audio: artifacts.audio, storage: artifacts.storage } : null,
      visual: includeFb ? { width: PACK4_SCREEN_WIDTH, height: PACK4_SCREEN_HEIGHT, draws: [] } : null,
      rng: {
        mode: rng.mode,
        calls: artifacts.rngCalls,
        total_calls: rng.total,
        state_digest: rng.digest(),
      },
      patchFired: artifacts.patchFired,
    };
  }

  function step(action, stepIndex) {
    if (closed) throw new Error('pack4-js-driver: step after close');
    if (stepIndex !== undefined && !Number.isInteger(stepIndex)) {
      throw new TypeError('pack4-js-driver: stepIndex must be an integer when provided');
    }
    const act = action ?? { kind: 'tick' };
    const kind = act.kind ?? 'tick';
    switch (kind) {
      case 'rng_sync':
        rng.configure(act);
        break;
      case 'tick':
        advanceClock(act);
        tickSession();
        stepCount += 1;
        break;
      case 'key': {
        const code = truncInt(act.code, 'key code');
        pressSeam(code);
        advanceClock(act);
        tickSession();
        releaseSeam(code);
        stepCount += 1;
        break;
      }
      case 'key_down':
        pressSeam(truncInt(act.code, 'key_down code'));
        stepCount += 1;
        break;
      case 'key_up':
        releaseSeam(truncInt(act.code, 'key_up code'));
        stepCount += 1;
        break;
      case 'pointer':
        pointerAction(act);
        stepCount += 1;
        break;
      case 'read':
        break;
      default:
        throw new RangeError(`Unsupported Pack 4 action kind: ${kind}`);
    }
    return buildObservation(drainArtifacts());
  }

  function close() {
    if (closed) return;
    closed = true; // no OS handles are held; the session is dropped with the driver
  }

  if (entry === 'newgame') {
    session.startNewGame();
  }
  // 'title': no map is entered (mapId stays null); the host title frame is
  // presentation-side and has no VM-session owner in this lane.
  settleBoot();

  return { step, readState, close };
}

/**
 * Fuzzer episode-factory contract: `async (seed) => stepFn` where
 * `stepFn(action, stepIndex)` yields adapter-shaped observations.
 * @param {Record<string, unknown>} [opts]
 * @returns {(seed?: number) => Promise<Function>}
 */
export function createJsEpisodeFactory(opts = {}) {
  return async (seed = 1) => {
    const driver = await createEpisodeDriver({ ...opts, seed });
    const stepFn = async (action, stepIndex) => driver.step(action, stepIndex);
    stepFn.close = () => driver.close();
    stepFn.driver = driver;
    return stepFn;
  };
}


