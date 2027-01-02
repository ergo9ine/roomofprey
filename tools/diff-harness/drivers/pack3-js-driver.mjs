// Independent Pack 3 (Room of Prey 3) product JS differential driver.
//
// Pure-Node sibling of `tools/diff-harness/pack3_adapter.py` (ARM32): it boots
// a fresh real `RoP3GameSession` from the staged `public/assets3` assets via
// the genuine product loaders (`loadRoP3Scenario`, `loadRoP3Catalogs`,
// `loadRoP3Content`) and replays the fuzzer's episode-factory contract
// (`tools/diff-harness/fuzzer.mjs`: `jsEpisodeFactory(seed) -> jsStepFn(action,
// stepIdx)`), emitting observations in the ARM adapter's step schema plus a
// drained `patchFired` list for the comparator's patched-mode write-sets.
//
// Semantic mapping notes (JS VM vs ARM32 guest):
// - `state` mirrors `Pack3Adapter.read_state()` field-for-field: scalar cells
//   come from the live run state / profile / world3 blocks, the ten switch
//   banks are padded/truncated to the adapter's exact byte widths, `bag` is
//   the 16-s16 `_bag` cell (missing slots read -1), and `useData` packs
//   [_useData+0 s16 item, +1 mode/slot byte, +3 use-char byte] to 4 bytes.
// - `bInGame` is episode-scoped (1 for a `newgame` entry, 0 for `title`); the
//   JS VM has no `_bInGame` byte, so menu/gameover transitions inside an
//   episode are not tracked back into it.
// - `cursor`/`camera` are null only before any map is entered (title entry);
//   in a room they are the world3 cursor/camera block s16 cells.
// - Ledgers are the VM effect outbox filtered to audio (`bgm`/`bgmStop`/
//   `sound`) and storage (`profileSave`/`quicksavePrompt`) effects — the VM
//   has no Midas/MX host calls, so entries keep VM effect shape, not the
//   guest's handle-based receipts.
// - `visual` carries no framebuffer (pure Node, no renderer): dimensions are
//   contractual and `draws` is empty, so pixel/draw channels diverge from
//   ARM32 by construction until a rasterizer is attached.
// - RNG `native` mode replays the ELF's additive UM_Rand table (cold .data,
//   cursors 3/0) and records every call; its `state_digest` hashes the
//   31-word table plus both cursor words (the guest hashes the table plus
//   its two saved pointer words, so native digests are not byte-identical).
//   `inject` mode mirrors the guest exactly (seeded LCG / queued raw values,
//   digest over <state,total_calls>).
// - Key/pointer presses drive the VM facade the way the product host does:
//   OK on a dialogue wait advances the box, OK on a popup dismisses it,
//   arrows/OK answer a select, otherwise the press latches into the world
//   (`world3KeyDown`/`world3Touch`) and is consumed by the next tick.

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import { loadRoP3Scenario } from '../../../src/packs/rop3/domain/scenario.js';
import {
  loadRoP3Catalogs, loadRoP3Content, validateRoP3BootContent,
} from '../../../src/packs/rop3/domain/data/catalogs.js';
import { roP3AnalogKeyFromRng } from '../../../src/packs/rop3/domain/state.js';
import { createRoP3PatchPolicy } from '../../../src/packs/rop3/domain/patches/policy.js';
import { rop3WorldView } from '../../../src/packs/rop3/domain/world.js';
import { ROP3_PACK } from '../../../src/game/packs/rop3-pack.js';

export const PACK3_SCREEN = Object.freeze({ width: 240, height: 400 });
const DEFAULT_DT_MS = 55;
const ACTION_KINDS = Object.freeze([
  'rng_sync', 'tick', 'key', 'key_down', 'key_up', 'pointer', 'read',
]);
const AUDIO_EFFECT_TYPES = new Set(['bgm', 'bgmStop', 'sound']);
const STORAGE_EFFECT_TYPES = new Set(['profileSave', 'quicksavePrompt']);
const KEY_OK = 0x35; // '5' — every fuzzer key is an ASCII keypad code
const KEY_UP = 0x32; // '2'
const KEY_DOWN = 0x38; // '8'

const sha256Hex = (buffer) => createHash('sha256').update(buffer).digest('hex');
const isOkKey = (code) => code === KEY_OK || code === -5;
const u8 = (value) => (value ?? 0) & 0xff;

/** Exact `pack3_adapter.py` SWITCH_BANKS widths, keyed to the JS owners. */
const BANK_READERS = Object.freeze([
  ['event', 94, (s) => s.game.swEventBytes],
  ['char', 4, (s) => s.game.swCharBytes],
  ['keyword', 53, (s) => s.game.swKeywordBytes],
  ['end', 4, (s) => s.profile.endings],
  ['door', 69, (s) => s.game.doorBytes],
  ['situ', 8, (s) => s.game.swSituBytes],
  ['select', 71, (s) => s.game.swSelectBytes],
  ['mission', 3, (s) => s.game.swMissionBytes],
  ['minimap', 6, (s) => s.game.miniMapBytes],
  ['profile', 26, (s) => s.game.swProfileBytes],
]);

function padBank(source, size) {
  const out = new Array(size).fill(0);
  const limit = Math.min(size, Array.isArray(source) ? source.length : 0);
  for (let i = 0; i < limit; i += 1) out[i] = u8(source[i]);
  return out;
}

/** `_bag`: 32 bytes = 16 little-endian s16 item ids, empty slots -1. */
function bagBytes(itemSlots) {
  const out = new Array(32).fill(0xff);
  for (let i = 0; i < 16; i += 1) {
    const value = Array.isArray(itemSlots) && i < itemSlots.length ? itemSlots[i] : -1;
    out[i * 2] = u8(value);
    out[i * 2 + 1] = u8((value ?? -1) >> 8);
  }
  return out;
}

/** `_useData` 4 bytes: s16 item id, mode/slot byte, use-char byte. */
function useDataBytes(game) {
  const item = game.useData?.[0] ?? -1;
  return [u8(item), u8(item >> 8), u8(game.useData?.[1] ?? -1), u8(game.useDataChar ?? -1)];
}

function readStateOf(session, inGame) {
  const view = session.world3 ? rop3WorldView(session.world3) : null;
  const hasMap = session.mapId !== null && session.mapId !== undefined && view !== null;
  const banks = {};
  for (const [key, size, read] of BANK_READERS) banks[key] = padBank(read(session), size);
  return {
    mapId: inGame ? (session.mapId ?? -1) : (session.mapId ?? 0),
    bInGame: inGame ? 1 : 0,
    clearCount: u8(session.game.clearCount ?? 0),
    cameraState: view ? view.cameraState : 0,
    bag: bagBytes(session.game.itemSlots),
    useData: inGame ? useDataBytes(session.game) : [0, 0, 0, 0],
    banks,
    cursor: hasMap ? { x: view.cursor.x, y: view.cursor.y } : null,
    camera: hasMap ? { x: view.camX, y: view.camY } : null,
  };
}

/** UM_Random cold .data (vm.js `ROP3_UM_RANDOM_STATE`): 31 words, cursors 3/0. */
const NATIVE_RNG_TABLE = Object.freeze([
  0x9a319039, 0x32d9c024, 0x9b663182, 0x5da1f342, 0xde3b81e0, 0xdf0a6fb5,
  0xf103bc02, 0x48f340fb, 0x7449e56b, 0xbeb1dbb0, 0xab5c5918, 0x946554fd,
  0x8c2e680f, 0xeb3d799f, 0xb11ee0b7, 0x2d436b86, 0xda672e2a, 0x1588ca88,
  0xe369735d, 0x904f35f7, 0xd7158fd6, 0x6fa6f051, 0x616e6b96, 0xac94efdc,
  0x36413f93, 0xc622c298, 0xf5a42ab8, 0x8a88d77b, 0xf5ad9d0e, 0x8999220b,
  0x27fb47b9,
]);

/** Recording UM_Rand: native additive table or guest-identical inject LCG. */
function createRngRecorder(defaultSeed) {
  const state = {
    mode: 'native',
    total: 0,
    calls: [],
    native: { table: [...NATIVE_RNG_TABLE], a: 3, b: 0 },
    inject: { state: Number(defaultSeed) >>> 0, queue: [] },
  };
  function drawNative(lo, hi) {
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || hi < lo) {
      throw new RangeError(`pack3-js-driver: invalid rng range ${lo}..${hi}`);
    }
    const native = state.native;
    const sum = (native.table[native.a] + native.table[native.b]) >>> 0;
    native.table[native.a] = sum;
    native.a = (native.a + 1) % native.table.length;
    native.b = (native.b + 1) % native.table.length;
    return lo + ((sum >>> 1) % (hi - lo + 1));
  }
  function drawInject(lo, hi) {
    const span = hi - lo + 1;
    if (span <= 0) return lo;
    let raw;
    if (state.inject.queue.length > 0) {
      raw = state.inject.queue.shift();
    } else {
      state.inject.state = (Math.imul(state.inject.state, 0x41c64e6d) + 0x3039) >>> 0;
      raw = (state.inject.state >>> 16) & 0x7fff;
    }
    return lo + (raw % span);
  }
  function rng(lo, hi) {
    const value = state.mode === 'inject' ? drawInject(lo, hi) : drawNative(lo, hi);
    state.total += 1;
    state.calls.push({ seq: state.total, lo, hi, value });
    return value;
  }
  function sync(action) {
    const mode = action.mode ?? 'native';
    if (mode !== 'native' && mode !== 'inject') {
      throw new RangeError(`pack3-js-driver: unsupported rng mode ${String(mode)}`);
    }
    state.mode = mode;
    if (mode === 'inject') {
      if (action.seed !== null && action.seed !== undefined) {
        state.inject.state = Number(action.seed) >>> 0;
      }
      state.inject.queue = Array.isArray(action.sequence)
        ? action.sequence.map((v) => Number(v) & 0x7fffffff) : [];
    }
  }
  function digest() {
    const buffer = Buffer.alloc(state.mode === 'inject' ? 8 : 132);
    if (state.mode === 'inject') {
      buffer.writeUInt32LE(state.inject.state >>> 0, 0);
      buffer.writeUInt32LE(state.total >>> 0, 4);
    } else {
      state.native.table.forEach((word, i) => buffer.writeUInt32LE(word >>> 0, i * 4));
      buffer.writeUInt32LE(state.native.a, 124);
      buffer.writeUInt32LE(state.native.b, 128);
    }
    return sha256Hex(buffer);
  }
  return {
    rng,
    sync,
    digest,
    drainCalls: () => { const calls = state.calls; state.calls = []; return calls; },
    get mode() { return state.mode; },
    get total() { return state.total; },
  };
}

async function readJsonAsset(root, name) {
  const path = join(root, 'public', 'assets3', name);
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch (err) {
    throw new Error(
      `pack3-js-driver: missing staged asset ${path} (expected public/assets3/${name} under root ${root})`,
      { cause: err },
    );
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error(`pack3-js-driver: invalid JSON in staged asset ${path}`, { cause: err });
  }
}

/** Room background sizes (`mt/IMG_M_%02d`) from the staged manifest. */
function imageDimensionsOf(manifestJson) {
  const dims = new Map();
  const byId = new Map((manifestJson.images ?? []).map((im) => [im.id, im]));
  for (const record of manifestJson.records ?? []) {
    const match = /^mt\/IMG_M_(\d+)$/.exec(record.name ?? '');
    const first = match ? byId.get((record.imageIds ?? [])[0]) : null;
    if (first) dims.set(Number(match[1]), { w: first.width, h: first.height });
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}

function dtMsOf(action) {
  const raw = Number(action.dt_ms ?? DEFAULT_DT_MS);
  return Number.isFinite(raw) ? Math.max(0, Math.trunc(raw)) : DEFAULT_DT_MS;
}

function codeOf(action) {
  const code = Math.trunc(Number(action.code));
  if (!Number.isFinite(code)) throw new TypeError('pack3-js-driver: key action needs a numeric code');
  return code;
}

function pointOf(action) {
  const x = Math.trunc(Number(action.x ?? 120));
  const y = Math.trunc(Number(action.y ?? 200));
  return { x: Number.isFinite(x) ? x : 120, y: Number.isFinite(y) ? y : 200 };
}

/**
 * Boot one independent Pack 3 episode on the real product VM.
 * @param {{root: string, pack?: number, mode?: string, entry?: string,
 *          seed?: number, includeFb?: boolean}} [options]
 * @returns {Promise<{step: Function, readState: Function, close: Function}>}
 */
export async function createEpisodeDriver(
  { root, pack = 3, mode = 'strict-original', entry = 'newgame', seed = 1, includeFb = false } = {},
) {
  if (pack !== 3) throw new RangeError(`pack3-js-driver: unsupported pack ${String(pack)}; expected 3`);
  if (typeof root !== 'string' || root.length === 0) {
    throw new TypeError('pack3-js-driver: root (repository root) is required');
  }
  if (entry !== 'newgame' && entry !== 'title') {
    throw new RangeError(`pack3-js-driver: unsupported entry ${String(entry)}; expected 'newgame' or 'title'`);
  }
  const patchQueue = [];
  const policy = createRoP3PatchPolicy({ mode, onPatchFired: (event) => patchQueue.push(event) });
  const [mapsJson, catalogsJson, contentJson, manifestJson] = await Promise.all([
    readJsonAsset(root, 'maps.json'),
    readJsonAsset(root, 'catalogs.json'),
    readJsonAsset(root, 'content.json'),
    readJsonAsset(root, 'manifest.json'),
  ]);
  const scenario = loadRoP3Scenario(mapsJson);
  loadRoP3Catalogs(catalogsJson);
  validateRoP3BootContent(contentJson);
  const content = loadRoP3Content(contentJson);
  const vmMaps = [...scenario.byScene.values()].map((scene) => ({
    ...scene, id: scene.sceneId,
    conditions: scene.conditions, functions: scene.functions, strings: scene.strings,
  }));
  const recorder = createRngRecorder(seed);
  const session = new RoP3GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imageDimensionsOf(manifestJson),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: content.endings.map((row) => row.section),
    rng: recorder.rng,
    policy,
  });
  let inGame;
  if (entry === 'newgame') {
    session.startNewGame();
    inGame = true;
  } else {
    // boot.js onStartApp parity: startup analog key + cold-boot rank time.
    session.game.analogKey0 = roP3AnalogKeyFromRng((lo, hi) => recorder.rng(lo, hi));
    session.game.rankTimeMs = 0x15752618;
    inGame = false;
  }
  session.drainEffects();
  recorder.drainCalls();
  patchQueue.length = 0;
  let clockMs = 0;
  let stepCount = 0;
  let closed = false;

  function selectKey(code) {
    const select = session.select;
    if (!select || select.confirmed === true) return;
    if (code === KEY_UP) session.moveSelectCursor(-1);
    else if (code === KEY_DOWN) session.moveSelectCursor(1);
    else if (isOkKey(code)) {
      const index = select.selected < select.options.length ? select.selected : 0;
      session.beginSelectConfirm(index, select.id, {});
    }
  }

  /** Returns true when the press latched into the world key slot. */
  function pressKey(code) {
    if (session.error) return false;
    if (isOkKey(code) && session.wait === 'dialogue') { session.advanceDialogue(); return false; }
    if (isOkKey(code) && session.wait === 'popup') { session.dismissPopup(); return false; }
    if (session.wait === 'select' && session.select) { selectKey(code); return false; }
    return session.world3KeyDown(code, clockMs) === true;
  }

  function tapPoint(x, y) {
    if (session.error) return;
    if (session.wait === 'dialogue') { session.advanceDialogue(); return; }
    if (session.wait === 'popup') { session.dismissPopup(); return; }
    if (session.wait !== null) return; // select/minigame/etc own the frame
    session.world3Touch(x, y);
  }

  function pointerStep(action, dtMs) {
    const sub = action.action ?? 'tap';
    const { x, y } = pointOf(action);
    if (sub === 'press') tapPoint(x, y);
    else if (sub === 'release') { /* pending touch is consumed at the next tick */ }
    else { // 'tap' (and any unknown sub-action, like the ARM adapter's else arm)
      tapPoint(x, y);
      clockMs += dtMs;
      session.tick(dtMs);
    }
  }

  async function step(action, stepIndex) {
    void stepIndex;
    void includeFb; // no rasterizer in pure Node: visual stays contractual-empty
    if (closed) throw new Error('pack3-js-driver: episode is closed');
    const act = action ?? { kind: 'tick' };
    const kind = act.kind ?? 'tick';
    if (!ACTION_KINDS.includes(kind)) {
      throw new RangeError(`Unsupported Pack 3 action kind: ${kind}`);
    }
    const dtMs = dtMsOf(act);
    let latched = false;
    let error = null;
    try {
      if (kind === 'rng_sync') recorder.sync(act);
      else if (kind === 'tick') { clockMs += dtMs; session.tick(dtMs); stepCount += 1; }
      else if (kind === 'key') {
        latched = pressKey(codeOf(act));
        clockMs += dtMs;
        session.tick(dtMs);
        stepCount += 1;
        if (latched) session.world3KeyUp();
      } else if (kind === 'key_down') { pressKey(codeOf(act)); stepCount += 1; }
      else if (kind === 'key_up') { session.world3KeyUp(); stepCount += 1; }
      else if (kind === 'pointer') { pointerStep(act, dtMs); stepCount += 1; }
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }
    const effects = session.drainEffects();
    const observation = {
      pack: 3,
      step: stepCount,
      clock_ms: clockMs,
      state: readStateOf(session, inGame),
      ledgers: inGame
        ? {
          audio: effects.filter((e) => AUDIO_EFFECT_TYPES.has(e.type)).map((e) => ({ ...e })),
          storage: effects.filter((e) => STORAGE_EFFECT_TYPES.has(e.type)).map((e) => ({ ...e })),
        }
        : null,
      visual: { width: PACK3_SCREEN.width, height: PACK3_SCREEN.height, draws: [] },
      rng: {
        mode: recorder.mode,
        calls: recorder.drainCalls(),
        total_calls: recorder.total,
        state_digest: recorder.digest(),
      },
      patchFired: patchQueue.splice(0, patchQueue.length),
    };
    if (error !== null) observation.error = error;
    return observation;
  }

  return {
    step,
    readState: () => readStateOf(session, inGame),
    close: () => { closed = true; },
  };
}

/**
 * Fuzzer episode factory: `(seed) => Promise<jsStepFn>` where the step
 * function matches `runTraceEpisode`'s `jsStepFn(action, stepIdx)` contract.
 * @param {{root: string, pack?: number, mode?: string, entry?: string,
 *          includeFb?: boolean}} [opts]
 */
export function createJsEpisodeFactory(opts = {}) {
  return async (seed) => {
    const driver = await createEpisodeDriver({ ...opts, seed });
    return (action, stepIndex) => driver.step(action, stepIndex);
  };
}
