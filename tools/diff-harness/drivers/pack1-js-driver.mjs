// Pack 1 product JS differential driver (pure Node, no browser/Unicorn).
//
// Independent counterpart to `tools/diff-harness/pack1_adapter.py`: boots a
// fresh genuine `GameSession` (src/game/vm.js) over the staged
// `public/assets` JSON through the real product loaders and answers the
// `tools/diff-harness/fuzzer.mjs` episode contract — `jsStepFn(action,
// stepIdx)` observations shaped like the ARM32 adapter's `step()` return:
//
//   { pack: 1, step, clock_ms, state, ledgers: { audio, storage },
//     visual: { width: 240, height: 400, draws: [] },
//     rng: { mode, calls, total_calls, state_digest }, patchFired }
//
// `state` mirrors `pack1_adapter.py:read_state()`: mapId/bInGame/skip/
// clearCount/cameraState, the 15-byte bag (0 for empty slots on
// Title/runtime, not the 0xff save-record empty byte), useData bytes,
// native-width switch banks, and cursor/camera words. `visual`
// carries no rasterizer in this pure-Node lane, so draws/framebuffer
// parity stays out of scope here.
//
// Semantic mapping caveats vs ARM32 (see readDriverState / step handlers):
//   - owners/token/queue/mainFrame/loadStep have no product session owner
//     in this lane and read their zero seeds; mapToLoad/loadWhat project
//     the JS pending loader.
//   - cameraState projects the JS camera owner: smooth/cursor-reserved
//     camera = 1, direct camera = 2, idle = 0 (pack1_adapter reads the
//     global _iCameraState s32 directly).
//   - The `_switchNPC` bank is rebuilt from the port's sparse
//     npcSwitches container with the native 8-rows-per-map slot fold
//     (s8 map > 52 aliases to map-48) and MSB-first 2-bit packing.
//   - Pointer coordinates are LCD screen coords (240x400), converted to
//     map-space through the session viewport origin + camera, mirroring
//     the browser host's GameFrame_checkTouchPoint consumption.
//   - Audio ledger entries are BGM-intent projections onto the ARM midas
//     vocabulary (`play`/`stop` with `bgm:<id>` names); guest clip handles
//     are heap addresses and intentionally reported as null. Storage
//     records only the opcode-54 profile write (`ot`, 9-byte record).
//   - Key quarters mirror the browser room-input lane at session scope:
//     directions run through NativeCursorInput + movePlayerCursor, OK
//     dispatches edge/inspect or advances dialogue/popup, '#' arms skip.
//     Menu-owned phone keys (quicksave/minimap/inventory/...) are queued
//     and consumed with no room effect — those owners are browser-host
//     concerns outside the pure VM lane.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { GameSession, isWorldPointInDisplayedMap } from '../../../src/packs/rop1/application/vm.js';
import {
  NativeCursorInput,
  inspectAt,
  tryRoomEdge,
  eligibleRoomEdge,
  movePlayerCursor,
  isRoomIdle,
} from '../../../src/packs/rop1/application/player-actions.js';
import {
  createPatchPolicy,
  getActivePatchPolicy,
  setActivePatchPolicy,
} from '../../../src/platform/contracts/patch-policy.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { loadMaps, INITIAL_BG_RESOLUTION } from '../../../src/resources/maps.js';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../../../src/resources/catalogs.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { loadLinkedText } from '../../../src/resources/linked-text.js';
import { PACK1_NATIVE_RANDOM_INITIAL } from '../../../src/packs/rop1/domain/native-random.js';

export const PACK1_DRIVER_WIDTH = 240;
export const PACK1_DRIVER_HEIGHT = 400;

const DEFAULT_DT_MS = 55; // pack1_adapter.DEFAULT_STEP_MS
const SKIP_CODE = 35; // phone '#' — EventMgr skip arm
const OK_CODES = new Set([53, -5]); // phone '5' / native OK (-5)
const DIRECTION_BY_CODE = new Map([
  [50, [0, -1]], [-1, [0, -1]],
  [56, [0, 1]], [-2, [0, 1]],
  [52, [-1, 0]], [-3, [-1, 0]],
  [54, [1, 0]], [-4, [1, 0]],
]);
const OK_OWNED_WAITS = new Set(['select', 'loader', 'minigame', 'gameover', 'credits', 'blocked']);
const POINTER_OWNED_WAITS = new Set(['loader', 'select', 'minigame', 'gameover', 'credits', 'blocked']);

// Native UM_Random table geometry (pack1_adapter._rng_state_digest).
const GUEST_BASE = 0x10000000;
const RNG_TABLE_OFFSET = 0x77f14; // 31 words (124 B) + front/rear ptr cells
const RNG_TABLE_ADDR = GUEST_BASE + RNG_TABLE_OFFSET;

// Native SWITCH_BANKS widths (pack1_adapter.SWITCH_BANKS).
const BANK_SIZES = Object.freeze({
  char: 7, keyword: 21, quest: 14, event: 27, map: 60, under: 3, npc: 143, end: 3,
});
const BAG_SLOTS = 15;
const NPC_ROWS_PER_MAP = 8;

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

/** Native UM_Random mirror + inject LCG/queue (elf_arm32_guest semantics).
 *  `range(lo, hi)` is the GameSession nativeRandom contract; in native
 *  mode the drawn value is unreachable to the guest ledger (recorded
 *  null there too), while the mirror table still advances identically. */
function createRngTracker(initialSeed = 1) {
  const tracker = {
    mode: 'native',
    total: 0,
    stepCalls: [],
    injectState: (Number(initialSeed) >>> 0) || 1,
    queue: [],
    words: Uint32Array.from(PACK1_NATIVE_RANDOM_INITIAL),
    front: 3,
    rear: 0,
  };
  tracker.configure = ({ mode = 'native', seed = null, sequence = null } = {}) => {
    if (mode !== 'native' && mode !== 'inject') {
      throw new RangeError(`pack1-js-driver: unsupported rng_sync mode '${mode}'`);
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
  tracker.range = (lo, hi) => tracker.rand(lo, hi);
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

/** BGM-intent journal: VM `bgm`/`mapEnter` effects in, ARM-shaped audio
 *  ledger entries out. Backing array is the recording stub also passed
 *  into the session options; the VM owns no audio lane, so drained
 *  effects are the record source. */
function createAudioJournal(backing) {
  const pending = backing;
  const play = (bgmId) => pending.push({ op: 'play', handle: null, name: `bgm:${bgmId}`, parameter: 1 });
  const stop = (bgmId) => pending.push({ op: 'stop', handle: null, name: `bgm:${bgmId}`, parameter: 0 });
  return {
    foldEffect(effect, assets) {
      if (!effect || typeof effect !== 'object') return;
      if (effect.type === 'bgm') {
        if (effect.enabled === 0) stop(effect.bgmId);
        else play(effect.bgmId);
      } else if (effect.type === 'mapEnter') {
        const musicId = assets.maps.get(effect.mapId)?.musicId;
        if (Number.isInteger(musicId) && musicId >= 0 && musicId < 255) play(musicId);
      }
    },
    drain() {
      return pending.splice(0, pending.length);
    },
  };
}

/** MX storage recorder (ARM entry shapes). The product session exposes
 *  no storage lane during fuzz steps; the one VM-originated write is the
 *  opcode-54 profile save (`ot`: 5 option bytes, 3 ending bytes, 1 SMS
 *  byte). Backing array is the recording stub passed into the session. */
function createStorageJournal(backing) {
  const pending = backing;
  return {
    recordProfileWrite(profile) {
      const bytes = Buffer.from([
        ...(profile.options ?? []).map(toU8),
        ...(profile.endings ?? []).map(toU8),
        toU8(profile.didAgreeSmsCnt ?? 0),
      ]);
      pending.push({ op: 'write', name: 'ot', size: bytes.length, sha256: sha256Hex(bytes) });
    },
    drain() {
      return pending.splice(0, pending.length);
    },
  };
}

async function readJsonAsset(root, name) {
  const path = join(root, 'public', 'assets', name);
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    throw new Error(`pack1-js-driver: missing staged asset ${path} (${error.message}); stage public/assets first`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`pack1-js-driver: malformed JSON in ${path} (${error.message})`);
  }
}

function buildImageDimensions(manifestJson, manifest) {
  const dims = {};
  for (const record of manifestJson.records || []) {
    if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(record.name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get((record.imageIds || [])[0]);
    if (first) dims[id] = { w: first.width, h: first.height };
  }
  for (const [initialId, rule] of Object.entries(INITIAL_BG_RESOLUTION)) {
    if (dims[initialId] === undefined && dims[rule.raw] !== undefined) {
      dims[initialId] = { ...dims[rule.raw] };
    }
  }
  return dims;
}

const ASSET_CACHE = new Map();

/** Load the staged pack-1 JSON set through the genuine product loaders
 *  (mirrors `applyBootPayloads` in src/packs/rop1/adapters/boot.js). Loader
 *  outputs are treated as read-only and cached per assets directory;
 *  each episode still boots a fresh GameSession. */
async function loadStagedAssets(root) {
  const assetsDir = join(root, 'public', 'assets');
  const cached = ASSET_CACHE.get(assetsDir);
  if (cached) return cached;
  const [manifestJson, mapsJson, catalogsJson, spritesJson, linkedJson] = await Promise.all([
    readJsonAsset(root, 'manifest.json'),
    readJsonAsset(root, 'maps.json'),
    readJsonAsset(root, 'catalogs.json'),
    readJsonAsset(root, 'sprites.json'),
    readJsonAsset(root, 'linked-text.json'),
  ]);
  const manifest = loadManifest(manifestJson, { base: '/' });
  const maps = loadMaps(mapsJson);
  const catalogs = loadCatalogs(catalogsJson);
  const sprites = loadSprites(spritesJson);
  const linkedText = loadLinkedText(linkedJson);
  const imageDimensions = buildImageDimensions(manifestJson, manifest);
  for (const map of mapsJson.maps) {
    if (imageDimensions[map.imageId] === undefined) {
      throw new Error(`pack1-js-driver: map ${map.id} image ${map.imageId} dimensions missing`);
    }
  }
  const bundle = Object.freeze({
    manifest, manifestJson, maps, mapsJson, catalogs, sprites, linkedText, imageDimensions,
  });
  ASSET_CACHE.set(assetsDir, bundle);
  return bundle;
}

function createProductSession(assets, { policy, rng, audioStub, storageStub }) {
  return new GameSession({
    mapsJson: assets.mapsJson,
    spritesJson: assets.sprites,
    imageDimensions: assets.imageDimensions,
    characterData: {
      profileOfRow: (rowId) => getCharacterProfile(assets.catalogs, rowId),
      profileName: (id) => getProfileName(assets.catalogs, id),
    },
    nativeRandom: rng,
    policy,
    clearCount: 0,
    audio: audioStub,
    storage: storageStub,
  });
}

function readBagBytes(inventory) {
  const slots = Array.isArray(inventory) ? inventory : [];
  const out = new Array(BAG_SLOTS).fill(0);
  for (let i = 0; i < Math.min(BAG_SLOTS, slots.length); i += 1) {
    out[i] = slots[i] === null || slots[i] === undefined ? 0 : toU8(slots[i]);
  }
  return out;
}

function readUseDataBytes(useData) {
  const src = Array.isArray(useData) ? useData : [];
  return [-1, -1, -1].map((fallback, i) => toU8(Number.isInteger(src[i]) ? src[i] : fallback));
}

/** Native getMapSwitchNpc slot fold (rop1 @0x3bae8 family): s8 maps
 *  above 52 alias down by 48 (53..99 -> 5..51, 100..118 -> 52..70). */
function npcSlotMap(mapId) {
  const m = toS8(mapId);
  return m > 52 ? m - 48 : m;
}

/** Rebuild the raw 143-byte `_switchNPC` bank (MSB-first 2-bit fields
 *  at slotMap*8 + sprite index) from the port's sparse container. */
function encodeNpcBank(npcSwitches) {
  const out = new Array(BANK_SIZES.npc).fill(0);
  for (const [mapKey, motions] of Object.entries(npcSwitches ?? {})) {
    const base = npcSlotMap(Number(mapKey)) * NPC_ROWS_PER_MAP;
    for (const [indexKey, motion] of Object.entries(motions ?? {})) {
      const field = base + Number(indexKey);
      if (!Number.isInteger(field) || field < 0 || field >= out.length * 4) continue;
      const byte = field >> 2;
      const shift = 6 - 2 * (field & 3);
      out[byte] = ((out[byte] & ~(3 << shift)) | ((motion & 3) << shift)) & 0xff;
    }
  }
  return out;
}

function readCameraState(snap) {
  if (snap.cameraKind === 'direct') return 2;
  if (snap.cameraKind === 'smooth' || snap.cursorCameraTarget != null) return 1;
  return 0;
}

/** `pack1_adapter.read_state()` schema over the live product session.
 *  Banks pad to native `.bss` widths (JS banks are dense-trimmed).
 *  Unowned ARM cells read zero seeds: owners, mainFrame, loadStep,
 *  token, queue. mapToLoad/loadWhat project the JS pending loader. */
function readDriverState(session) {
  const snap = session.snapshot();
  const inGame = snap.mapId !== null && snap.mapId !== undefined;
  const pendingMap = snap.pendingMapId ?? session.pendingLoader?.targetMapId ?? null;
  const switches = snap.switches ?? {};
  return {
    mapId: toU8(inGame ? snap.mapId : 0),
    bInGame: inGame ? 1 : 0,
    owners: [null, null, null],
    mapToLoad: pendingMap === null || pendingMap === undefined ? (inGame ? -1 : 0) : toS8(pendingMap),
    loadWhat: (Number.isInteger(session.pendingLoader?.kind) ? session.pendingLoader.kind : 0) >>> 0,
    loadStep: 0,
    mainFrame: 0,
    skip: snap.skipping ? 1 : 0,
    clearCount: toU8(snap.clearCount ?? 0),
    cameraState: readCameraState(snap),
    token: [0, 0, 0],
    queue: [0, 0, 0, 0],
    bag: readBagBytes(snap.inventory),
    useData: readUseDataBytes(snap.useData),
    banks: {
      char: padBank(switches.char, BANK_SIZES.char),
      keyword: padBank(switches.keywords, BANK_SIZES.keyword),
      quest: padBank(switches.quest, BANK_SIZES.quest),
      event: padBank(switches.events, BANK_SIZES.event),
      map: padBank(switches.minimap, BANK_SIZES.map),
      under: padBank(switches.under, BANK_SIZES.under),
      npc: encodeNpcBank(snap.npcSwitches),
      end: padBank(session.getProfile()?.endings, BANK_SIZES.end),
    },
    cursor: !inGame ? null : { x: toS16(snap.cursor.x), y: toS16(snap.cursor.y) },
    camera: !inGame ? null : { x: toS16(snap.camera.x), y: toS16(snap.camera.y) },
  };
}

/**
 * Boot one independent Pack 1 episode driver.
 * @param {{ root?: string, pack?: number, mode?: string, entry?: string,
 *           seed?: number, includeFb?: boolean }} [options]
 * @returns {Promise<{ step: Function, readState: Function, close: Function }>}
 */
export async function createEpisodeDriver({
  root,
  pack = 1,
  mode = 'strict-original',
  entry = 'newgame',
  seed = 1,
  includeFb = false,
} = {}) {
  void includeFb; // pure-Node lane carries no framebuffer; draws stay []
  if (pack !== 1) throw new RangeError(`pack1-js-driver: pack must be 1, got ${pack}`);
  if (entry !== 'newgame' && entry !== 'title') {
    throw new RangeError(`pack1-js-driver: entry must be 'newgame' or 'title', got '${entry}'`);
  }
  const repoRoot = root ?? process.cwd();
  const assets = await loadStagedAssets(repoRoot);

  const fired = [];
  const policy = createPatchPolicy({ mode, onPatchFired: (event) => fired.push(event) });
  const prevActive = getActivePatchPolicy();
  setActivePatchPolicy(policy);

  const rng = createRngTracker(seed);
  const audioStub = [];
  const storageStub = [];
  const session = createProductSession(assets, {
    policy, rng, audioStub, storageStub,
  });
  const audio = createAudioJournal(audioStub);
  const storage = createStorageJournal(storageStub);
  let clockMs = 0;
  let stepCount = 0;
  let closed = false;
  let pendingPoint = null;

  const clockNow = () => clockMs;

  function ensureInput() {
    session.nativeCursorInput ??= new NativeCursorInput(session.nativeDirectionKeys, policy);
    return session.nativeCursorInput;
  }

  function drainEffectsToJournals() {
    for (const effect of session.drainEffects()) {
      audio.foldEffect(effect, assets);
      if (effect?.type === 'profileSave') storage.recordProfileWrite(session.exportProfile());
    }
  }

  function settleBoot() {
    // ARM boot drains its channels and discards them; mirror that here.
    drainEffectsToJournals();
    audio.drain();
    storage.drain();
    rng.drainCalls();
    fired.length = 0;
  }

  function pressKey(code) {
    if (!Number.isInteger(code)) throw new TypeError(`pack1-js-driver: key code must be an integer, got ${code}`);
    const input = ensureInput();
    const delta = DIRECTION_BY_CODE.get(code);
    if (delta) {
      input.queueKey({ kind: 'direction', dx: delta[0], dy: delta[1], nativeKey: code, clock: clockNow });
    } else {
      const kind = OK_CODES.has(code) ? 'ok' : 'menu';
      input.queueKey({ kind, nativeKey: code, clock: clockNow });
    }
  }

  function releaseKey(code) {
    session.nativeCursorInput?.releaseKey(code, { now: clockMs });
  }

  function processDirectionKey(input, key, snap) {
    if (input.confirmation?.motion === 0) input.confirmation = null;
    if (input.confirmation || snap.cursor.visible === false) {
      input.finishDirectionProcess();
      return;
    }
    const move = input.directionMove(clockNow, { pcShiftFast: false });
    if (!move) return;
    if (move.step === 0 || snap.mapId === null) {
      input.finishDirectionProcess();
      return;
    }
    movePlayerCursor(session, snap, key.dx, key.dy, { nativeKeyStep: move.step });
    input.finishDirectionProcess();
  }

  function dispatchOk(snap) {
    if (snap.wait === 'popup') { session.dismissPopup(); return; }
    if (snap.wait === 'delay') { session.cutDelay(); return; }
    if (snap.wait === 'dialogue') {
      if (!snap.select) session.advanceDialogue();
      return;
    }
    if (OK_OWNED_WAITS.has(snap.wait)) return;
    if (!isRoomIdle(snap) || snap.mapId === null || snap.cursor.visible === false) return;
    if (eligibleRoomEdge(snap) !== 0) { tryRoomEdge(session, snap); return; }
    inspectAt(session, { x: snap.cursor.x, y: snap.cursor.y }, snap, assets.maps.get(snap.mapId), assets.sprites, policy);
  }

  function processCommandKey(input, key, snap) {
    input.takeKey();
    if (key.kind === 'menu' && key.nativeKey === SKIP_CODE) {
      if (session.nativeKeptSkipAdmitted()) session.setSkipEvent(true);
      return;
    }
    if (key.kind === 'ok') dispatchOk(snap);
  }

  /** GameFrame_KeyProcess at session scope: camera gate first (the key
   *  stays latched), then direction movement or command dispatch. Keys
   *  latch across key_down/tick boundaries exactly like the guest slot. */
  function processQueuedKey() {
    const input = session.nativeCursorInput;
    if (!input?.key) return;
    const snap = session.snapshot();
    if (snap.cursorCameraTarget != null) {
      if (input.key.kind === 'direction') input.noteCameraGateProcess();
      return;
    }
    if (input.key.kind === 'direction') {
      // Host cursor lane is idle-gated: a direction latched during an
      // event stays queued for the first idle Process (command keys are
      // ungated here because dispatchOk owns the wait-by-wait verdicts).
      if (!isRoomIdle(snap)) return;
      processDirectionKey(input, input.key, snap);
    } else processCommandKey(input, input.key, snap);
  }

  function screenToWorld(snap, x, y) {
    return {
      x: x - snap.viewport.origin.x + snap.camera.x,
      y: y - snap.viewport.origin.y + snap.camera.y,
    };
  }

  /** Render-phase point consumption (GameFrame_checkTouchPoint): event
   *  waits dismiss/advance, idle rooms touch-move Y-then-X then confirm. */
  function applyTap(x, y) {
    const snap = session.snapshot();
    if (snap.mapId === null || snap.viewport === null) return;
    if (!isRoomIdle(snap)) {
      if (POINTER_OWNED_WAITS.has(snap.wait)) return;
      if (snap.wait === 'popup') session.dismissPopup();
      else if (snap.wait === 'dialogue' && !snap.select) session.advanceDialogue();
      return;
    }
    if (snap.cursor.visible === false) return;
    const world = screenToWorld(snap, x, y);
    if (!isWorldPointInDisplayedMap(snap, world.x, world.y)) return;
    session.touchMoveTo(snap.cursor.x, world.y, { axis: 'y' });
    const mid = session.snapshot();
    session.touchMoveTo(world.x, mid.cursor.y, { axis: 'x' });
    const after = session.snapshot();
    if (eligibleRoomEdge(after) !== 0) { tryRoomEdge(session, after); return; }
    inspectAt(session, world, after, assets.maps.get(snap.mapId), assets.sprites, policy);
  }

  function consumeQueuedPoint() {
    const queued = session.nativeCursorInput?.takePoint() ?? pendingPoint;
    pendingPoint = null;
    if (queued) applyTap(queued.x, queued.y);
  }

  function pressPointer(x, y) {
    pendingPoint = { x, y };
    ensureInput().queuePoint({ x, y });
  }

  function releasePointer() {
    pendingPoint = null;
    if (session.nativeCursorInput) session.nativeCursorInput.point = null;
  }

  function tickFrame(dtMs) {
    processQueuedKey();
    clockMs += dtMs;
    session.tick();
    session.didRender();
    consumeQueuedPoint();
  }

  function pointerAction(action, dtMs) {
    const sub = action.action ?? 'tap';
    const x = clampInt(Number.isFinite(action.x) ? action.x : 120, -32768, 32767);
    const y = clampInt(Number.isFinite(action.y) ? action.y : 200, -32768, 32767);
    if (sub === 'press') {
      pressPointer(x, y);
    } else if (sub === 'release') {
      releasePointer();
    } else if (sub === 'tap') {
      pressPointer(x, y);
      tickFrame(dtMs);
      releasePointer();
    } else {
      throw new RangeError(`pack1-js-driver: unsupported pointer action '${sub}'`);
    }
  }

  function readState() {
    return readDriverState(session);
  }

  function buildObservation() {
    const state = readState();
    const audioEntries = audio.drain();
    const storageEntries = storage.drain();
    return {
      pack: 1,
      step: stepCount,
      clock_ms: clockMs,
      state,
      ledgers: state.bInGame ? { audio: audioEntries, storage: storageEntries } : null,
      visual: { width: PACK1_DRIVER_WIDTH, height: PACK1_DRIVER_HEIGHT, draws: [] },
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
    if (closed) throw new Error('pack1-js-driver: step after close');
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
      case 'read':
        break;
      default:
        throw new RangeError(`pack1-js-driver: unsupported action kind '${kind}'`);
    }
    drainEffectsToJournals();
    return buildObservation();
  }

  function close() {
    if (closed) return;
    closed = true;
    pendingPoint = null;
    if (getActivePatchPolicy() === policy) setActivePatchPolicy(prevActive);
  }

  if (entry === 'newgame') session.startNewGame({ route: 0, clearCount: 0 });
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
