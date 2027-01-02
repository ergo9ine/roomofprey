// Pack 2 product JS differential driver (pure Node, no browser/Unicorn).
//
// Independent counterpart to `tools/diff-harness/pack2_adapter.py`: boots the
// genuine product stack (`RoP2GameSession` over the staged `public/assets2`
// JSON via the real `loadRoP2Scenario`/`loadRoP2Content` loaders) and answers
// the `tools/diff-harness/fuzzer.mjs` episode contract — `jsStepFn(action,
// stepIdx)` observations shaped like the ARM32 adapter's `step()` return:
//
//   { pack: 2, step, clock_ms, state, ledgers: { audio, storage },
//     visual: { width: 240, height: 400, draws: [] },
//     rng: { mode, calls, total_calls, state_digest }, patchFired }
//
// `state` mirrors `pack2_adapter.py:read_state()` field-for-field where the
// product session owns the bytes (switch banks at native widths/digests,
// bag, useData, cursor/camera words, hero/team/clear, play/rank clocks,
// options, audio policy fields). `visual` carries no rasterizer in this
// pure-Node lane, so draws/framebuffer parity stays out of scope here.
//
// Semantic mapping caveats vs ARM32 (see readDriverState / step handlers):
//   - `owners`, `keyLatch.bKey/doubleClick`, `netMenu.state`,
//     `keywordAccess`, `audio.vibrator`, `cursor.okLatch` have no product
//     session owner in this lane and read their zero/`-1` seeds.
//   - Pointer coordinates are LCD coords; the room cursor is stored raw
//     (map-space conversion is the browser host's job), exact at camera 0,0.
//   - Audio ledger entries are SoundMgr-intent projections onto the ARM
//     midas vocabulary (`play`/`stop` with record names); guest clip handles
//     are heap addresses and intentionally reported as null.
//   - Storage stays empty: the product session exposes no MX storage lane
//     during fuzz steps (profile persistence is a browser-host concern).
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { loadManifest, siteBaseFromUrl } from '../../../src/resources/assets.js';
import { BoundedAssetCache } from '../../../src/platform/adapters/resource-scope.js';
import { ROP2_PACK } from '../../../src/game/packs/rop2-pack.js';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { loadRoP2Content } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { loadRoP2Sprites } from '../../../src/packs/rop2/domain/data/sprites.js';
import {
  createRoP2PatchPolicy,
  getActiveRoP2PatchPolicy,
  setActiveRoP2PatchPolicy,
} from '../../../src/packs/rop2/domain/patches/policy.js';
import {
  advanceAudio,
  applyVolumeOption,
  initialAudioState,
  BGM_RECORD_NAMES,
  SFX_RECORD_NAMES,
} from '../../../src/packs/rop2/application/audio.js';
import { OPTION_DEFAULTS } from '../../../src/packs/rop2/domain/options.js';
import { PACK2_NATIVE_RANDOM_INITIAL } from '../../../src/packs/rop2/domain/native-random.js';
import { rop2SkyHoldByte } from '../../../src/packs/rop2/domain/sky.js';
import { parseSpriteRecord } from '../../../src/packs/rop2/presentation/render/sprite.js';
import {
  createEvtSprResolver,
  createFocusLineResolver,
} from '../../../src/packs/rop2/presentation/render/effects.js';

export const PACK2_DRIVER_WIDTH = 240;
export const PACK2_DRIVER_HEIGHT = 400;

const DEFAULT_DT_MS = 55; // pack2_adapter.DEFAULT_STEP_MS
const NATIVE_INIT_RANK_TIME_MS = 359999000; // GameData_extern_init _lRankTime @0x97fa8 (saves.js)
const OK_KEY = 53; // phone '#' — the textbox/OK key (fuzzer PACK_PROFILES keys)
const CURSOR_KEYS = Object.freeze({ 50: [0, -1], 52: [-1, 0], 54: [1, 0], 56: [0, 1] });
const KEY_STEP_PX = 5; // game.cursorDefSpd (src/game/state.js createGameState)
const DOOR_TRIGGER = 2; // ROP2_PACK.triggers.ok

// Guest UM_Random table geometry (elf_arm32_guest BASE + adapter digest).
const GUEST_BASE = 0x10000000;
const RNG_TABLE_OFFSET = 0x8d4e4; // 31 words (124 B) + front/rear ptr cells
const RNG_TABLE_ADDR = GUEST_BASE + RNG_TABLE_OFFSET;

// Native SWITCH_BANKS widths (pack2_adapter.SWITCH_BANKS).
const BANK_SIZES = Object.freeze({
  event: 51, char: 3, keyword: 42, end: 4, door: 63, situ: 5, select: 11, profile: 23,
});

const toU8 = (v) => (Number.isInteger(v) ? v & 0xff : 0);
const toS8 = (v) => ((Number.isInteger(v) ? v : 0) << 24) >> 24;
const toS16 = (v) => (((Number.isInteger(v) ? v : 0) & 0xffff) << 16) >> 16;
const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.trunc(v)));

function padBank(source, size) {
  const src = Array.isArray(source) ? source : [];
  const out = new Array(size).fill(0);
  for (let i = 0; i < Math.min(size, src.length); i += 1) out[i] = toU8(src[i]);
  return out;
}

function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/** Native UM_Random mirror + inject LCG/queue (elf_arm32_guest semantics). */
function createRngTracker(initialSeed = 1) {
  const tracker = {
    mode: 'native',
    total: 0,
    stepCalls: [],
    injectState: (Number(initialSeed) >>> 0) || 1,
    queue: [],
    words: Uint32Array.from(PACK2_NATIVE_RANDOM_INITIAL),
    front: 3,
    rear: 0,
  };
  tracker.configure = ({ mode = 'native', seed = null, sequence = null } = {}) => {
    if (mode !== 'native' && mode !== 'inject') {
      throw new RangeError(`pack2-js-driver: unsupported rng_sync mode '${mode}'`);
    }
    tracker.mode = mode;
    if (seed !== null && seed !== undefined) tracker.injectState = seed >>> 0;
    tracker.queue = Array.isArray(sequence)
      ? sequence.map((v) => Number(v) & 0x7fffffff)
      : [];
  };
  tracker.nextNativeRaw = () => {
    const value = (tracker.words[tracker.front] + tracker.words[tracker.rear]) >>> 0;
    tracker.words[tracker.front] = value;
    tracker.front = (tracker.front + 1) % 31;
    tracker.rear = (tracker.rear + 1) % 31;
    return value >>> 1;
  };
  tracker.nextInjectRaw = () => {
    if (tracker.queue.length > 0) return tracker.queue.shift();
    tracker.injectState = (Math.imul(tracker.injectState, 0x41c64e6d) + 0x3039) >>> 0;
    return (tracker.injectState >>> 16) & 0x7fff;
  };
  tracker.rand = (lo, hi) => {
    tracker.total += 1;
    const span = hi - lo + 1;
    if (tracker.mode === 'inject') {
      const raw = tracker.nextInjectRaw();
      const value = span > 0 ? lo + (raw % span) : lo;
      tracker.stepCalls.push({ seq: tracker.total, lo, hi, value });
      return value;
    }
    const value = span > 0 ? lo + (tracker.nextNativeRaw() % span) : lo;
    if (span <= 0) tracker.nextNativeRaw();
    tracker.stepCalls.push({ seq: tracker.total, lo, hi, value: null });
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
    const buf = Buffer.alloc(132);
    for (let i = 0; i < 31; i += 1) buf.writeUInt32LE(tracker.words[i] >>> 0, i * 4);
    buf.writeUInt32LE((RNG_TABLE_ADDR + tracker.front * 4) >>> 0, 124);
    buf.writeUInt32LE((RNG_TABLE_ADDR + tracker.rear * 4) >>> 0, 128);
    return sha256Hex(buf);
  };
  return tracker;
}

/** SoundMgr reducer journal: VM effects in, ARM-shaped ledger entries out. */
function createAudioJournal(policy) {
  let state = applyVolumeOption(initialAudioState(), OPTION_DEFAULTS[0]);
  let pending = [];
  const ledgerEntry = (intent) => {
    if (intent.play === 'bgm') {
      return { op: 'play', handle: null, name: BGM_RECORD_NAMES[intent.id] ?? null, parameter: intent.loop };
    }
    if (intent.play === 'sfx') {
      return { op: 'play', handle: null, name: SFX_RECORD_NAMES[intent.id] ?? null, parameter: 0 };
    }
    return { op: 'stop', handle: null, name: null, parameter: 0 };
  };
  const fold = (event) => {
    const step = advanceAudio(state, event, { policy });
    state = step.state;
    for (const intent of step.intents) pending.push(ledgerEntry(intent));
  };
  return {
    get state() { return state; },
    fold,
    foldEffect(effect, scenario) {
      if (!effect || typeof effect !== 'object') return;
      if (effect.type === 'param1' && (effect.opcode === 66 || effect.opcode === 67)) {
        fold({ type: 'opcode', opcode: effect.opcode, operand: effect.value });
      } else if (effect.type === 'bgmStop') {
        fold({ type: 'opcode', opcode: 24 });
      } else if (effect.type === 'mapEnter') {
        const scene = scenario.byScene.get(effect.mapId);
        if (scene) fold({ type: 'map', music: scene.header.music });
      }
    },
    drain() {
      const entries = pending;
      pending = [];
      return entries;
    },
  };
}

/** MX storage recorder (ARM entry shapes). The product session exposes no
 *  storage calls during fuzz steps, so this journal normally drains empty;
 *  it exists so the ledger contract is explicit, not silently absent. */
function createStorageJournal() {
  let pending = [];
  return {
    recordRead(name, size, exists) { pending.push({ op: 'read', name, size, exists }); },
    recordWrite(name, data) {
      const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data ?? []);
      pending.push({ op: 'write', name, size: bytes.length, sha256: sha256Hex(bytes) });
    },
    recordDelete(name, existed) { pending.push({ op: 'delete', name, existed }); },
    drain() {
      const entries = pending;
      pending = [];
      return entries;
    },
  };
}

async function readJsonAsset(root, name) {
  const path = join(root, 'public', 'assets2', name);
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    throw new Error(`pack2-js-driver: missing staged asset ${path} (${error.message}); stage public/assets2 first`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`pack2-js-driver: malformed JSON in ${path} (${error.message})`);
  }
}

/** Load the staged pack-2 JSON set through the genuine product loaders
 *  (mirrors `createRoP2Boot` in src/packs/rop2/adapters/boot.js). */
async function loadStagedAssets(root) {
  const [manifestJson, mapsJson, spritesJson, contentJson] = await Promise.all([
    readJsonAsset(root, 'manifest.json'),
    readJsonAsset(root, 'maps.json'),
    readJsonAsset(root, 'sprites.json'),
    readJsonAsset(root, 'content.json'),
  ]);
  const manifest = loadManifest(manifestJson, { base: siteBaseFromUrl('http://127.0.0.1/') });
  const scenario = loadRoP2Scenario(mapsJson);
  const content = loadRoP2Content(contentJson);
  loadRoP2Sprites(spritesJson);

  const definitionBytes = new Map();
  for (const sprite of spritesJson.sprites || []) {
    if (sprite.kind === 'definition' && typeof sprite.payloadHex === 'string') {
      definitionBytes.set(sprite.name, hexToBytes(sprite.payloadHex));
    }
  }
  const parsedDefs = new BoundedAssetCache({ byteBudget: 4 * 1024 * 1024, maxEntries: 128, autoReleaseDrawable: false });
  const parseDefinition = (name) => {
    if (parsedDefs.has(name)) return parsedDefs.get(name);
    const bytes = definitionBytes.get(name);
    const record = bytes ? parseSpriteRecord(bytes, name) : null;
    parsedDefs.set(name, record);
    return record;
  };
  const containerNames = new Set(manifest.recordByName.keys());
  const evtSprResolver = createEvtSprResolver({ containerNames, parseDefinition });
  const focusLineResolver = createFocusLineResolver({ containerNames, parseDefinition });

  const imageDimensions = new Map();
  for (const record of manifestJson.records || []) {
    if (!record.name || !record.name.startsWith('mt/IMG_M_')) continue;
    const id = Number(record.name.slice('mt/IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get((record.imageIds || [])[0]);
    if (first) imageDimensions.set(id, { w: first.width, h: first.height });
  }
  const recordDims = (name) => {
    const rec = manifest.recordByName.get(name);
    const img = rec ? manifest.imageById.get((rec.imageIds || [])[0]) : null;
    return img ? { w: img.width, h: img.height } : null;
  };
  return { scenario, content, evtSprResolver, focusLineResolver, imageDimensions, recordDims };
}

function createProductSession(assets, { policy, rng }) {
  const vmMaps = [];
  for (const scene of assets.scenario.byScene.values()) {
    vmMaps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  return new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: assets.imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
    evtSprResolver: assets.evtSprResolver,
    focusLineResolver: assets.focusLineResolver,
    skyHoldByte: () => rop2SkyHoldByte(assets.recordDims('i/IMG_SKY_0')?.h ?? 0, PACK2_DRIVER_HEIGHT, { policy }),
    policy,
    patchPolicy: policy,
    rng,
  });
}

function readBagBytes(game) {
  const slots = Array.isArray(game.itemSlots) ? game.itemSlots : [];
  const out = new Array(24).fill(0); // 12 native s16 slots, zero-extended types
  for (let i = 0; i < Math.min(12, slots.length); i += 1) out[i * 2] = toU8(slots[i]);
  return out;
}

function readUseDataBytes(game) {
  const type = Number.isInteger(game.useData?.[0]) ? game.useData[0] : -1;
  const slot = Number.isInteger(game.useData?.[1]) ? game.useData[1] : -1;
  const actor = Number.isInteger(game.useDataChar) ? game.useDataChar : 0;
  return [type & 0xff, (type >> 8) & 0xff, slot & 0xff, actor & 0xff];
}

function readAudioState(audioState, options, inGame) {
  return {
    volumeLevel: toU8(audioState.volumeLevel),
    loadedBgmIdx: toS8(audioState.loadedBgmIdx),
    bgmEnabled: audioState.bgmEnabled ? 1 : 0,
    sfxEnabled: audioState.sfxEnabled ? 1 : 0,
    vibrator: toU8(Array.isArray(options) && Number.isInteger(options[5]) ? options[5] : OPTION_DEFAULTS[5]),
    sceneBgmIdx: inGame ? toS8(audioState.sceneBgmIdx) : 0,
    requestedBgmIdx: inGame ? toS8(audioState.requestedBgmIdx) : 0,
    bgmPlaying: audioState.bgmPlaybackArmed ? 1 : 0,
    currentBgmClipIdx: toS8(audioState.currentBgmClipIdx),
    currentEffClipIdx: toU8(audioState.currentEffClipIdx),
    optionsRealBgIdx: inGame ? toS8(audioState.optionsRealBgIdx ?? -1) : 0,
  };
}

/** `pack2_adapter.read_state()` schema over the live product session.
 *  Banks pad to native `.bss` widths (JS banks are sparse/dense-trimmed).
 *  Unowned ARM cells read zero seeds: owners, netMenu.state,
 *  keywordAccess, audio.vibrator, cursor.okLatch, keyLatch.bKey/doubleClick. */
function readDriverState(session, audioState, keyLatch) {
  const game = session.game;
  const inGame = session.mapId !== null && session.mapId !== undefined;
  const cursorPos = inGame ? session.getRoomCursor() : null;
  const cameraPos = inGame ? session.getRoomCamera() : null;
  const options = typeof session.getRoP2Options === 'function'
    ? session.getRoP2Options()
    : session.rop2Options;
  const sms = typeof session.getRoP2SmsAgreeCount === 'function'
    ? session.getRoP2SmsAgreeCount()
    : session.profile?.didAgreeSmsCnt;
  return {
    mapId: toS16(inGame ? session.mapId : 0),
    bInGame: inGame ? 1 : 0,
    owners: [null, null, null],
    mapToLoad: Number.isInteger(session.pendingMapId) ? toS16(session.pendingMapId) : (inGame ? -1 : 0),
    loadWhat: (Number.isInteger(session.pendingLoader?.kind) ? session.pendingLoader.kind : 0) >>> 0,
    mainFrame: (session.gameFrameCount | 0) >>> 0,
    skip: session.skipping ? 1 : 0,
    heroChar: toU8(game.heroChar ?? 0),
    teamIdx: toU8(game.teamIdx ?? 0),
    clearCount: toU8(game.clearCount ?? 0),
    playTimeMs: Math.trunc(game.playTimeMs ?? 0),
    rankTimeMs: Math.trunc(game.rankTimeMs ?? 0),
    cameraState: toS8(session.camFx?.state ?? 0),
    bag: readBagBytes(game),
    useData: inGame ? readUseDataBytes(game) : [0, 0, 0, 0],
    options: padBank(options, 8),
    audio: readAudioState(audioState, options, inGame),
    keyLatch: { code: keyLatch.code | 0, bKey: 0, doubleClick: 0 },
    netMenu: { state: 0, smsAgreeCount: toU8(sms ?? 0) },
    listUpChar: padBank(game.listUpCharBytes, 3),
    passCharIdx: padBank(game.passCharBytes, 3),
    keywordAccess: [0, 0, 0, 0],
    collSwitch: (game.collSwitch ?? 0) >>> 0,
    banks: {
      event: padBank(game.eventBytes, BANK_SIZES.event),
      char: padBank(game.charBytes, BANK_SIZES.char),
      keyword: padBank(game.keywordBytes, BANK_SIZES.keyword),
      end: padBank(session.profile?.endings, BANK_SIZES.end),
      door: padBank(game.doorSwitchBytes, BANK_SIZES.door),
      situ: padBank(game.situBytes, BANK_SIZES.situ),
      select: padBank(game.selectBytes, BANK_SIZES.select),
      profile: padBank(game.profileSwitchBytes, BANK_SIZES.profile),
    },
    cursor: cursorPos === null ? null : {
      x: toS16(cursorPos.x),
      y: toS16(cursorPos.y),
      okLatch: toU8(session.cursorBlock?.okLatch ?? 0),
    },
    camera: cameraPos === null ? null : { x: toS16(cameraPos.x), y: toS16(cameraPos.y) },
  };
}

/**
 * Boot one independent Pack 2 episode driver.
 * @param {{ root?: string, pack?: number, mode?: string, entry?: string,
 *           seed?: number, includeFb?: boolean }} [options]
 * @returns {Promise<{ step: Function, readState: Function, close: Function }>}
 */
export async function createEpisodeDriver({
  root,
  pack = 2,
  mode = 'strict-original',
  entry = 'newgame',
  seed = 1,
  includeFb = false,
} = {}) {
  void includeFb; // pure-Node lane carries no framebuffer; draws stay []
  if (pack !== 2) throw new RangeError(`pack2-js-driver: pack must be 2, got ${pack}`);
  if (entry !== 'newgame' && entry !== 'title') {
    throw new RangeError(`pack2-js-driver: entry must be 'newgame' or 'title', got '${entry}'`);
  }
  const repoRoot = root ?? process.cwd();
  const assets = await loadStagedAssets(repoRoot);

  const fired = [];
  const policy = createRoP2PatchPolicy({ mode, onPatchFired: (event) => fired.push(event) });
  const prevActive = getActiveRoP2PatchPolicy();
  setActiveRoP2PatchPolicy(policy);

  const rng = createRngTracker(seed);
  const session = createProductSession(assets, { policy, rng: trackerRand(rng) });
  const audio = createAudioJournal(policy);
  const storage = createStorageJournal();
  const keyLatch = { code: 0 };
  let clockMs = 0;
  let stepCount = 0;
  let closed = false;

  function trackerRand(tracker) {
    const rand = (lo, hi) => tracker.rand(lo, hi);
    rand.next = () => {
      if (tracker.mode === 'inject') return tracker.nextInjectRaw();
      return tracker.nextNativeRaw();
    };
    return rand;
  }

  function drainEffectsToAudio() {
    for (const effect of session.drainEffects()) {
      audio.foldEffect(effect, assets.scenario);
    }
  }

  function settleBoot() {
    // ARM boot drains its channels and discards them; mirror that here.
    drainEffectsToAudio();
    audio.drain();
    storage.drain();
    rng.drainCalls();
    fired.length = 0;
  }

  function startFromTitle() {
    audio.fold({ type: 'title', phase: 'exit' });
    session.startNewGame({ clearCount: 0 });
  }

  function interactOk() {
    if (session.mapId === null || session.mapId === undefined) {
      if (entry !== 'title') startFromTitle();
      return;
    }
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select' && session.select?.options?.length) session.respondSelect(0);
  }

  function nudgeCursor(code) {
    const delta = CURSOR_KEYS[code];
    if (!delta || session.mapId === null || session.mapId === undefined) return;
    if (session.wait !== null) return;
    const pos = session.getRoomCursor();
    session.setRoomCursor(pos.x + delta[0] * KEY_STEP_PX, pos.y + delta[1] * KEY_STEP_PX);
  }

  function pressKey(code) {
    keyLatch.code = code | 0;
    if (code === OK_KEY) interactOk();
    else nudgeCursor(code);
  }

  function releaseKey(code) {
    if (keyLatch.code === (code | 0)) keyLatch.code = 0;
  }

  function tickFrame(dtMs) {
    clockMs += dtMs;
    if (session.mapId !== null && session.mapId !== undefined) session.tick(dtMs);
  }

  function dispatchDoorAt(x, y) {
    if (session.wait !== null || (session.funcQueue?.length ?? 0) > 0) return;
    const door = (session.game.doors ?? []).find(
      (d) => d.w > 0 && d.h > 0 && x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h && d.eventId != null,
    );
    if (door) session.dispatchEvent(DOOR_TRIGGER, door.eventId);
  }

  function pressPointer(x, y) {
    if (session.mapId === null || session.mapId === undefined) {
      if (entry !== 'title') startFromTitle();
      return;
    }
    session.setRoomCursor(x, y);
    if (session.wait === 'dialogue' || session.wait === 'popup' || session.wait === 'select') {
      interactOk();
    } else {
      dispatchDoorAt(x, y);
    }
  }

  function pointerAction(action, dtMs) {
    const sub = action.action ?? 'tap';
    const x = clampInt(Number.isFinite(action.x) ? action.x : 120, -32768, 32767);
    const y = clampInt(Number.isFinite(action.y) ? action.y : 200, -32768, 32767);
    if (sub === 'press') {
      pressPointer(x, y);
    } else if (sub === 'release') {
      // PointRelease only: the press already landed; no frame runs.
    } else if (sub === 'tap') {
      pressPointer(x, y);
      tickFrame(dtMs);
    } else {
      throw new RangeError(`pack2-js-driver: unsupported pointer action '${sub}'`);
    }
  }

  function readState() {
    return readDriverState(session, audio.state, keyLatch);
  }

  function buildObservation() {
    const drainedAudio = audio.drain();
    const drainedStorage = storage.drain();
    return {
      pack: 2,
      step: stepCount,
      clock_ms: clockMs,
      state: readState(),
      ledgers: (session.mapId !== null && session.mapId !== undefined) ? { audio: drainedAudio, storage: drainedStorage } : null,
      visual: { width: PACK2_DRIVER_WIDTH, height: PACK2_DRIVER_HEIGHT, draws: [] },
      rng: {
        mode: rng.mode,
        calls: rng.drainCalls(),
        total_calls: rng.total,
        state_digest: rng.digest(),
      },
      patchFired: fired.splice(0, fired.length),
    };
  }

  function step(action = { kind: 'tick' }, _stepIndex = 0) {
    if (closed) throw new Error('pack2-js-driver: step after close');
    const act = action ?? { kind: 'tick' };
    const kind = act.kind ?? 'tick';
    const dtMs = Number.isFinite(act.dt_ms) ? Math.trunc(act.dt_ms) : DEFAULT_DT_MS;
    switch (kind) {
      case 'rng_sync':
        rng.configure(act);
        break;
      case 'tick':
        tickFrame(dtMs);
        stepCount += 1;
        break;
      case 'key': {
        const code = Math.trunc(act.code);
        pressKey(code);
        tickFrame(dtMs);
        releaseKey(code);
        stepCount += 1;
        break;
      }
      case 'key_down':
        pressKey(Math.trunc(act.code));
        stepCount += 1;
        break;
      case 'key_up':
        releaseKey(Math.trunc(act.code));
        stepCount += 1;
        break;
      case 'pointer':
        pointerAction(act, dtMs);
        stepCount += 1;
        break;
      case 'hide':
        stepCount += 1;
        break;
      case 'show':
        clockMs += dtMs;
        stepCount += 1;
        break;
      case 'read':
        break;
      default:
        throw new RangeError(`pack2-js-driver: unsupported action kind '${kind}'`);
    }
    drainEffectsToAudio();
    return buildObservation();
  }

  function close() {
    if (closed) return;
    closed = true;
    if (getActiveRoP2PatchPolicy() === policy) setActiveRoP2PatchPolicy(prevActive);
  }

  if (entry === 'title') {
    session.game.rankTimeMs = NATIVE_INIT_RANK_TIME_MS;
  } else {
    session.startNewGame({ clearCount: 0 });
  }
  settleBoot();

  return { step, readState, close };
}

/**
 * Fuzzer episode-factory contract: `async (seed) => stepFn` where
 * `stepFn(action, stepIndex)` yields adapter-shaped observations.
 * The per-episode `seed` seeds the inject LCG (applied on `rng_sync`);
 * the boot stream stays native, matching the ARM guest's boot state.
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
