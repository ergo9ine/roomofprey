/**
 * Method ③ (invariants) Node domain-invariant & seeded-fuzzer module for
 * Packs 1 & 2. Pure Node model evidence over the REAL VMs, saves and
 * catalogs staged under `public/assets/` (Pack 1) and `public/assets2/`
 * (Pack 2) — never browser-live proof.
 *
 * Each pack runner executes, in order:
 *   1. a save/load round-trip & byte-idempotence test on a rich,
 *      non-trivial state (Pack 1 via `saveGame`/`loadGame` over an
 *      injected memory storage plus `snapshotState`/`restoreState`;
 *      Pack 2 via the native-record codecs `encodeRunSave` /
 *      `encodeItemSave` / `encodeOptionSave` and `applyLoad` /
 *      `applyItemLoad`, plus the session checkpoint seam), with
 *      corrupt/truncated/wrong-type payload probes that must reject
 *      cleanly (Pack 1) or fail closed with TypeError/RangeError
 *      (Pack 2 codec contract);
 *   2. seeded model fuzzing: `seeds` runs of `steps` deterministic
 *      `mulberry32` valid facade actions through the real session,
 *      each seed executed twice to prove 2-run determinism.
 *
 * All randomness is seeded (`mulberry32` from `scripts/qa-fuzz.mjs`);
 * no wall-clock seeds, no `Math.random`. Findings are created via
 * `createFinding` with `method: 'invariants'`. Runners return
 * `{ ok, status, metrics, findings }` and never throw to the caller:
 * `status` is `'blocked'` when staged assets are missing, `'error'`
 * on an unexpected runner failure, `'findings'` when any finding was
 * recorded, else `'ok'`.
 *
 * Byte comparisons over `Uint8Array` records use plain index loops —
 * never `assert.deepEqual` on TypedArrays.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import {
  loadCatalogs,
  getCharacterProfile,
  getProfileName,
} from '../../../src/resources/catalogs.js';
import {
  isRoomIdle,
  inspectAt,
  useItemOn,
  pickUseSlot,
  clearUse,
  selectUseCharacter,
  tryRoomEdge,
  combineItems,
  disassembleItem,
  combinableWith,
  disassemblyFor,
  dismissAcquisition,
  choiceOptions,
  answerChoice,
  unlockedCharacters,
} from '../../../src/packs/rop1/application/player-actions.js';
import {
  setSwitchEvent,
  setSwitchUnder,
  setSwitchChar,
  setSwitchQuest,
  setSwitchKeyword,
  setSwitchMiniMap,
  insertItem,
  writeNpcSwitch,
  snapshotState,
  restoreState,
} from '../../../src/platform/classic/state.js';
import {
  setSwitchEndOn,
  exportProfile,
  importProfile,
} from '../../../src/platform/classic/profile.js';
import {
  saveGame,
  loadGame,
  peekSave,
  validateEnvelope,
  createEnvelope,
  RUN_SLOT,
  slotKey,
} from '../../../src/packs/rop1/application/saves.js';
import {
  mulberry32,
  stableStringify,
  hashSnapshot,
  checkInvariants,
} from '../../../scripts/qa-fuzz.mjs';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { loadRoP2Content } from '../../../src/packs/rop2/domain/data/catalogs.js';
import {
  encodeRunSave,
  decodeRunSave,
  encodeItemSave,
  decodeItemSave,
  encodeOptionSave,
  decodeOptionSave,
  applyLoad,
  applyItemLoad,
  RUN_SAVE_FIELDS,
  RUN_SAVE_BYTES,
  ITEM_SAVE_BYTES,
  OPTION_SAVE_BYTES,
  RESTART_CARRYOVER_FIELDS,
} from '../../../src/packs/rop2/domain/saves.js';
import { npcSwitchBank } from '../../../src/packs/rop2/domain/state.js';
import { createFinding } from './report-schema.mjs';

const METHOD = 'invariants';
const HERE = 'tools/parity-suite/lib/invariants-pack12.mjs';
const PACK1_TICK_BUDGET = 30000;
const PACK2_DRAIN_BUDGET = 9000;

/**
 * Lightweight `Map`-backed `localStorage`-compatible stub for
 * save/load round-trip tests. `getItem` returns `null` for missing
 * keys and `setItem` coerces values with `String(...)`, matching the
 * Web Storage semantics `src/packs/rop1/application/saves.js` relies on.
 */
export function createMemoryStorage() {
  const map = new Map();
  const storage = {
    getItem(key) {
      const k = String(key);
      return map.has(k) ? map.get(k) : null;
    },
    setItem(key, value) {
      map.set(String(key), String(value));
    },
    removeItem(key) {
      map.delete(String(key));
    },
    clear() {
      map.clear();
    },
    key(index) {
      const keys = [...map.keys()];
      return Number.isInteger(index) && index >= 0 && index < keys.length ? keys[index] : null;
    },
  };
  Object.defineProperty(storage, 'length', {
    enumerable: true,
    get: () => map.size,
  });
  return storage;
}

/** Plain-loop byte equality for Uint8Array / byte arrays (never deepEqual). */
function bytesEqual(a, b) {
  if (a == null || b == null || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/** Semantic equality for JSON-shaped values via the shared stable stringify. */
function stableEq(a, b) {
  return stableStringify(a) === stableStringify(b);
}

function makeFinding(pack, kind, title, detail, extra = null, severity = 'defect') {
  return createFinding({
    pack,
    method: METHOD,
    kind,
    severity,
    title,
    detail,
    location: HERE,
    reproducer: extra && extra.seed !== undefined ? { seed: extra.seed } : null,
    extra,
  });
}

function finishResult(findings, metrics, statusOverride = null) {
  const status = statusOverride ?? (findings.length > 0 ? 'findings' : 'ok');
  return { ok: status === 'ok', status, metrics, findings };
}

function normalizeArgs({ root, seeds = 5, steps = 60 } = {}) {
  return {
    rootDir: typeof root === 'string' && root !== '' ? root : process.cwd(),
    seedCount: Number.isInteger(seeds) && seeds >= 1 ? seeds : 5,
    stepCount: Number.isInteger(steps) && steps >= 1 ? steps : 60,
  };
}

function isFiniteNum(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Basic snapshot sanity used by `domain-invariants.mjs --canary`:
 * VM error present, packed inventory holes / over-capacity / bad
 * ranges, and non-finite camera / cursor / viewport numbers.
 * Accepts Pack 1 snapshots (`inventory`) and Pack 2 snapshots
 * (`inventory` plus `camFx`). Returns `{ ok, issues }`.
 */
function basicInventoryIssues(inventory) {
  const issues = [];
  if (inventory === undefined) return issues;
  if (!Array.isArray(inventory)) {
    issues.push('inventory-shape: inventory not an array');
    return issues;
  }
  if (inventory.length > 15) issues.push('inventory-shape: over capacity 15');
  let seenHole = false;
  for (const slot of inventory) {
    if (slot === null || slot === undefined) { seenHole = true; continue; }
    if (seenHole) { issues.push('inventory-hole: non-null slot after hole (store not packed)'); break; }
    if (!Number.isInteger(slot) || slot < 0 || slot > 255) {
      issues.push(`inventory-range: item ${slot} outside 0..255`);
      break;
    }
  }
  return issues;
}

function basicCameraIssues(snap) {
  const issues = [];
  const camera = snap.camera;
  if (camera != null && (!isFiniteNum(camera.x) || !isFiniteNum(camera.y))) {
    issues.push('camera-nonfinite: camera x/y not finite');
  }
  const cursor = snap.cursor;
  if (cursor != null && (!isFiniteNum(cursor.x) || !isFiniteNum(cursor.y))) {
    issues.push('cursor-nonfinite: cursor x/y not finite');
  }
  const vp = snap.viewport;
  if (vp != null) {
    const nums = [vp.dims?.w, vp.dims?.h, vp.displayed?.w, vp.displayed?.h,
      vp.origin?.x, vp.origin?.y, vp.maxscroll?.x, vp.maxscroll?.y];
    if (!nums.every(isFiniteNum)) issues.push('camera-nonfinite: viewport not finite');
  }
  const fx = snap.camFx;
  if (fx != null) {
    const nums = [fx.camX, fx.camY, fx.cursorX, fx.cursorY];
    if (!nums.every((v) => v === undefined || isFiniteNum(v))) {
      issues.push('camera-nonfinite: camFx not finite');
    }
  }
  return issues;
}

export function validateBasicSnapshot(snap) {
  const issues = [];
  if (!snap || typeof snap !== 'object') {
    return { ok: false, issues: ['snapshot-missing'] };
  }
  if (snap.error != null) {
    issues.push(`vm-error: ${snap.error?.message ?? 'unknown halt'}`);
  }
  issues.push(...basicInventoryIssues(snap.inventory ?? snap.itemSlots));
  issues.push(...basicCameraIssues(snap));
  return { ok: issues.length === 0, issues };
}

/**
 * Helpers for `domain-invariants.mjs --canary`: exposes
 * `validateBasicSnapshot` so the canary lane can self-check the
 * inventory-hole / non-finite-camera / VM-error predicates without
 * booting a pack.
 */
export function checkInvariantCanaryHelpers() {
  return { validateBasicSnapshot };
}

/* ------------------------------------------------------------ Pack 1 world -- */

const PACK1_REQUIRED_FILES = Object.freeze([
  'public/assets/maps.json',
  'public/assets/sprites.json',
  'public/assets/catalogs.json',
  'public/assets/manifest.json',
  'public/assets/linked-text.json',
]);

function readJson(rootDir, rel) {
  return JSON.parse(readFileSync(join(rootDir, rel), 'utf8'));
}

/** Load the real Pack 1 world (same construction as `scripts/qa-fuzz.mjs`). */
function loadPack1World(rootDir) {
  const missing = PACK1_REQUIRED_FILES.filter((rel) => !existsSync(join(rootDir, rel)));
  if (missing.length > 0) return { missing };
  const mapsJson = readJson(rootDir, 'public/assets/maps.json');
  const spritesJson = readJson(rootDir, 'public/assets/sprites.json');
  const manifest = readJson(rootDir, 'public/assets/manifest.json');
  const linkedText = readJson(rootDir, 'public/assets/linked-text.json');
  const catalogs = loadCatalogs(readJson(rootDir, 'public/assets/catalogs.json'));
  const imageDimensions = {};
  const imagesById = new Map((manifest.images || []).map((image) => [image.id, image]));
  for (const record of manifest.records || []) {
    if (!record?.name || !record.name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(record.name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = imagesById.get(record.imageIds?.[0]);
    if (first) imageDimensions[id] = { w: first.width, h: first.height };
  }
  const characterData = {
    profileOfRow: (row) => {
      try { return getCharacterProfile(catalogs, row); } catch { return null; }
    },
    profileName: (id) => {
      try { return getProfileName(catalogs, id); } catch { return null; }
    },
  };
  const ctx = {
    mapsJson,
    spritesJson,
    imageDimensions,
    catalogs,
    mapsById: new Map(mapsJson.maps.map((m) => [m.id, m])),
    spriteDefs: new Map(spritesJson.sprites.map((r) => [r.name, r])),
    characterData,
    sessionOptions: { mapsJson, spritesJson, imageDimensions, characterData },
  };
  const linkedTextCount = Array.isArray(linkedText)
    ? linkedText.length
    : Object.keys(linkedText ?? {}).length;
  return { ctx, linkedTextCount, mapCount: mapsJson.maps.length };
}

/**
 * Drain ordinary waits to room idle (mirrors `scripts/qa-fuzz.mjs`).
 * Returns `{ idle: true, consumed }`, or `{ idle: false, boundary }`
 * at a minigame / gameover / credits stop, which is recorded honestly
 * and never auto-resolved into fake progress.
 */
function drainPack1(session, catalogs, rng) {
  let ticks = 0;
  let consumed = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drain halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return { idle: true, consumed };
    if (ticks++ > PACK1_TICK_BUDGET) {
      throw new Error(`drain: tick budget ${PACK1_TICK_BUDGET} exceeded at map ${snap.mapId} wait ${snap.wait}`);
    }
    switch (snap.wait) {
      case 'dialogue':
        consumed += 1;
        session.advanceDialogue();
        break;
      case 'popup':
        consumed += 1;
        dismissAcquisition(session, catalogs, snap.popup.type);
        break;
      case 'select': {
        consumed += 1;
        const options = choiceOptions(snap);
        answerChoice(session, Math.floor(rng() * options.length));
        break;
      }
      case 'animation':
      case 'title':
        session.didRender();
        session.tick();
        break;
      case 'minigame':
        return { idle: false, boundary: `minigame:${snap.pendingRequest?.id ?? '?'}` };
      case 'gameover':
        return { idle: false, boundary: `gameover:${snap.pendingRequest?.id ?? '?'}` };
      case 'credits':
        session.returnToMenu();
        return { idle: false, boundary: 'credits-menu' };
      default:
        if (snap.wait === null || ['delay', 'image', 'yield', 'yieldTo', 'camera', 'cursor',
          'effect', 'mapEffect', 'focus', 'fade', 'fade44', 'shake', 'loader'].includes(snap.wait)) {
          session.tick();
        } else {
          throw new Error(`drain: unknown wait kind ${snap.wait}`);
        }
        break;
    }
  }
}

function pack1EventCandidates(snap, mapRecord) {
  const out = [];
  for (const [index, zone] of (snap.zones || []).entries()) {
    if (zone && zone.enabled !== false && Number.isInteger(zone.eventId)) {
      out.push({ kind: 'zone', index, eventId: zone.eventId, rect: { x: zone.x, y: zone.y, w: zone.w, h: zone.h } });
    }
  }
  for (const [index, door] of (snap.doors || []).entries()) {
    if (door && Number.isInteger(door.eventId) && door.w > 0 && door.h > 0) {
      out.push({ kind: 'door', index, eventId: door.eventId, rect: { x: door.x, y: door.y, w: door.w, h: door.h } });
    }
  }
  for (const sprite of mapRecord?.sprites || []) {
    if (Number.isInteger(sprite.eventId)) {
      out.push({ kind: 'sprite', index: sprite.index ?? -1, eventId: sprite.eventId, point: { x: sprite.x, y: sprite.y } });
    }
  }
  return out;
}

function pack1RandomPoint(rect, rng) {
  return {
    x: rect.x + Math.floor(rng() * Math.max(1, rect.w + 1)),
    y: rect.y + Math.floor(rng() * Math.max(1, rect.h + 1)),
  };
}

function withPack1Profile(session, snap) {
  return { ...snap, profileEndings: [...session.getProfile().endings] };
}

/**
 * Checkpoint round-trip at a legal idle stop (mirrors qa-fuzz):
 * export must not mutate the live run or its outside profile, the
 * restored entry flow must reproduce map / banks / inventory / timer,
 * and `serialize()` must stay legal at the same stop.
 */
function pack1CheckpointRoundtrip(session, ctx, label) {
  const before = withPack1Profile(session, session.snapshot());
  const beforeHash = hashSnapshot(before);
  const profileBefore = JSON.stringify(session.exportProfile());
  const checkpoint = session.exportCheckpoint({});
  const restored = GameSession.importCheckpoint(structuredClone(checkpoint), ctx.sessionOptions);
  const res = drainPack1(restored, ctx.catalogs, mulberry32(0xc0ffee));
  if (!res.idle) return { session: restored, boundary: res.boundary };
  const after = restored.snapshot();
  const mismatches = [];
  if (after.mapId !== before.mapId) mismatches.push(`mapId ${before.mapId} -> ${after.mapId}`);
  for (const bank of ['events', 'under', 'char', 'quest', 'keywords', 'minimap']) {
    if (!stableEq(after.switches[bank], before.switches[bank])) mismatches.push(`bank ${bank}`);
  }
  if (!stableEq(after.inventory, before.inventory)) mismatches.push('inventory');
  if (!stableEq(after.timer, before.timer)) mismatches.push('timer');
  if (mismatches.length > 0) {
    throw new Error(`checkpoint roundtrip mismatch (${label}): ${mismatches.join(', ')}`);
  }
  const back = GameSession.deserialize(structuredClone(session.serialize()), ctx.sessionOptions);
  if (back.snapshot().mapId !== before.mapId) throw new Error('serialize roundtrip changed mapId');
  if (JSON.stringify(session.exportProfile()) !== profileBefore) {
    throw new Error('checkpoint roundtrip mutated the outside profile');
  }
  if (hashSnapshot(withPack1Profile(session, session.snapshot())) !== beforeHash) {
    throw new Error('checkpoint export mutated the live run');
  }
  return { session: restored, boundary: null };
}

/** Poke a rich non-trivial persistent state onto an idle Pack 1 session. */
function pokeRichPack1State(session) {
  const g = session.game;
  setSwitchEvent(g, 5, 1); setSwitchEvent(g, 33, 1);
  setSwitchEvent(g, 200, 1); setSwitchEvent(g, 301, 1);
  setSwitchUnder(g, 3, 1); setSwitchUnder(g, 44, 1); setSwitchUnder(g, 150, 1);
  setSwitchChar(g, 2, 1); setSwitchChar(g, 7, 2); setSwitchChar(g, 11, 3);
  setSwitchQuest(g, 9, 3); setSwitchQuest(g, 50, 1); setSwitchQuest(g, 80, 2);
  setSwitchKeyword(g, 11, 2); setSwitchKeyword(g, 60, 1);
  setSwitchMiniMap(g, 13, true); setSwitchMiniMap(g, 140, true);
  for (const packed of [12, 34, 12, 77, 5, 99]) insertItem(g, packed);
  writeNpcSwitch(g, session.snapshot().mapId, 1, 1);
  writeNpcSwitch(g, session.snapshot().mapId, 4, 2);
  g.timer = { minutes: 17, running: false };
  const profile = session.getProfile();
  setSwitchEndOn(profile, 0);
  setSwitchEndOn(profile, 3);
  setSwitchEndOn(profile, 17);
  profile.options[0] = 2;
  profile.options[1] = 1;
  profile.options[3] = 4;
}

function checkpointDiffKeys(a, b) {
  const keys = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  const diffs = [];
  for (const key of keys) {
    if (!stableEq(a?.[key], b?.[key])) diffs.push(key);
  }
  return diffs;
}

/**
 * Pack 1 save/load round-trip & idempotence over the real envelope:
 * rich state -> `saveGame` -> `loadGame` (profile restored through
 * the host seam, exactly like the app: the profile persists outside
 * the run checkpoint) -> semantic equality on every persistent lane,
 * plus second-round byte idempotence at checkpoint and envelope
 * level (envelope compared with its own `savedAt` held fixed, since
 * the wall-clock stamp is host metadata, not run state).
 */
function pack1RoundTrip(ctx, findings, metrics) {
  const out = { raw1: null };
  const session = new GameSession({ ...ctx.sessionOptions, clearCount: 0 });
  session.startNewGame();
  const opening = drainPack1(session, ctx.catalogs, mulberry32(0xc0ffee));
  metrics.roundtripOpening = opening.idle ? 'idle' : `boundary:${opening.boundary}`;
  if (!opening.idle) {
    findings.push(makeFinding(1, 'roundtrip-skipped',
      'Pack 1 round-trip skipped: opening reached a boundary',
      `opening drain stopped at ${opening.boundary}; the rich-state save test needs a room-idle stop.`,
      { boundary: opening.boundary }, 'warning'));
    return out;
  }
  pokeRichPack1State(session);
  const snapA = snapshotState(session.game);
  const snapB = snapshotState(restoreState(JSON.parse(JSON.stringify(snapA))));
  metrics.snapshotStateEqual = stableEq(snapA, snapB);
  if (!metrics.snapshotStateEqual) {
    findings.push(makeFinding(1, 'save-roundtrip-mismatch',
      'Pack 1 snapshotState/restoreState round-trip mismatch',
      'snapshotState(restoreState(snapshot)) differs from the original snapshot.'));
  }
  const storage = createMemoryStorage();
  const { envelope, key } = saveGame(storage, RUN_SLOT, session, {
    playtimeMs: 12345,
    mapTitle: 'invariants-probe',
  });
  const raw1 = storage.getItem(key);
  out.raw1 = raw1;
  const profileCopy = importProfile(exportProfile(session.getProfile()));
  const loaded = loadGame(storage, RUN_SLOT, { ...ctx.sessionOptions, profile: profileCopy });
  const drained = drainPack1(loaded.session, ctx.catalogs, mulberry32(0xbeef));
  metrics.roundtripLoaded = drained.idle ? 'idle' : `boundary:${drained.boundary}`;
  if (!drained.idle) {
    findings.push(makeFinding(1, 'roundtrip-skipped',
      'Pack 1 round-trip semantic check skipped: restored entry reached a boundary',
      `restored entry drain stopped at ${drained.boundary} on map ${loaded.session.snapshot().mapId}.`,
      { boundary: drained.boundary }, 'warning'));
    return out;
  }
  const before = session.snapshot();
  const after = loaded.session.snapshot();
  const mismatches = [];
  if (after.mapId !== before.mapId) mismatches.push(`mapId ${before.mapId} -> ${after.mapId}`);
  for (const bank of ['events', 'under', 'char', 'quest', 'keywords', 'minimap']) {
    if (!stableEq(after.switches[bank], before.switches[bank])) mismatches.push(`bank ${bank}`);
  }
  if (!stableEq(after.inventory, before.inventory)) mismatches.push('inventory');
  if (!stableEq(after.timer, before.timer)) mismatches.push('timer');
  if (!stableEq(after.npcSwitches, before.npcSwitches)) mismatches.push('npcSwitches');
  if (after.clearCount !== before.clearCount) mismatches.push('clearCount');
  if (!stableEq(exportProfile(loaded.session.getProfile()), exportProfile(session.getProfile()))) {
    mismatches.push('profile');
  }
  metrics.roundtripSemanticEqual = mismatches.length === 0;
  if (mismatches.length > 0) {
    findings.push(makeFinding(1, 'save-roundtrip-mismatch',
      'Pack 1 save/load round-trip changed persistent state',
      `mismatched lanes: ${mismatches.join(', ')}.`,
      { mismatches }));
  }
  const c1 = envelope.checkpoint;
  const c2 = loaded.session.exportCheckpoint({ timerRemainingMs: 0 });
  const checkpointEqual = stableEq(c1, c2);
  metrics.checkpointByteIdempotent = checkpointEqual;
  if (!checkpointEqual) {
    findings.push(makeFinding(1, 'save-byte-idempotence',
      'Pack 1 checkpoint is not a fixed point under save/load',
      `export(decode(encode(S))) differs from encode(S) at checkpoint keys: ${checkpointDiffKeys(c1, c2).join(', ')}.`,
      { keys: checkpointDiffKeys(c1, c2) }));
  }
  const envelope2 = createEnvelope({
    slot: RUN_SLOT,
    kind: envelope.kind,
    checkpoint: c2,
    fingerprint: envelope.fingerprint,
    savedAt: envelope.savedAt,
    playtimeMs: envelope.playtimeMs,
    mapTitle: envelope.mapTitle,
    gamePackId: envelope.gamePackId ?? 1,
  });
  metrics.envelopeByteIdempotent = JSON.stringify(envelope) === JSON.stringify(envelope2);
  if (!metrics.envelopeByteIdempotent) {
    findings.push(makeFinding(1, 'save-byte-idempotence',
      'Pack 1 envelope bytes differ after one save/load round',
      're-encoded envelope (savedAt held fixed) is not byte-identical to the first encoding.'));
  }
  const storage2 = createMemoryStorage();
  saveGame(storage2, RUN_SLOT, loaded.session, { playtimeMs: 12345, mapTitle: 'invariants-probe' });
  const c3 = JSON.parse(storage2.getItem(slotKey(RUN_SLOT))).checkpoint;
  metrics.secondRoundEqual = stableEq(c2, c3);
  if (!metrics.secondRoundEqual) {
    findings.push(makeFinding(1, 'save-byte-idempotence',
      'Pack 1 checkpoint second round is not stable',
      `second-round checkpoint differs at keys: ${checkpointDiffKeys(c2, c3).join(', ')}.`,
      { keys: checkpointDiffKeys(c2, c3) }));
  }
  return out;
}

function isCrashError(error) {
  return error instanceof TypeError
    || error instanceof RangeError
    || error instanceof ReferenceError;
}

/**
 * Corrupt/truncated/wrong-type save payloads against the real
 * `validateEnvelope` / `peekSave` / `loadGame` seams. Contract:
 * `validateEnvelope` and `peekSave` never throw (structured
 * rejection), and `loadGame` rejects with a plain `Error` naming the
 * reason. An escaping TypeError/RangeError/ReferenceError, or a
 * corrupt payload that is silently accepted, is a defect.
 */
function pack1CorruptProbes(raw1, ctx, findings, metrics) {
  const key = slotKey(RUN_SLOT);
  const env = (patch) => JSON.stringify({
    format: 'roomofprey-checkpoint-v1',
    version: 1,
    kind: 'quick',
    slot: RUN_SLOT,
    savedAt: '2027-01-01T00:00:00.000Z',
    fingerprint: null,
    playtimeMs: 0,
    mapTitle: null,
    checkpoint: { kind: 'room-checkpoint', version: 1, mapId: 105, route: 0 },
    ...patch,
  });
  const raws = [
    'not json',
    '{"format":"roomofprey-checkpoint-v1","version":1',
    'null',
    '[]',
    '42',
    '"just a string"',
    env({ format: 'bogus-format' }),
    env({ version: 99 }),
    JSON.stringify({ format: 'roomofprey-checkpoint-v1', version: 1, playtimeMs: 0 }),
    env({ checkpoint: { kind: 'room-checkpoint', version: 9, mapId: 105, route: 0 } }),
    env({ checkpoint: { kind: 'room-checkpoint', version: 1, mapId: 'far away', route: 0 } }),
    env({ playtimeMs: 'a while' }),
  ];
  if (typeof raw1 === 'string' && raw1.length > 4) {
    raws.push(raw1.slice(0, Math.floor(raw1.length / 2)));
    raws.push(`${raw1.slice(0, -3)}xxx`);
  }
  let rejected = 0;
  for (const [index, raw] of raws.entries()) {
    const storage = createMemoryStorage();
    storage.setItem(key, raw);
    let peeked = null;
    try {
      peeked = peekSave(storage, RUN_SLOT);
    } catch (error) {
      findings.push(makeFinding(1, 'save-corrupt-crash',
        `Pack 1 peekSave crashed on corrupt payload #${index}`,
        `${error.constructor.name}: ${error.message}`,
        { caseIndex: index, seam: 'peekSave' }));
      continue;
    }
    if (peeked !== null && peeked.ok) {
      findings.push(makeFinding(1, 'save-corrupt-accepted',
        `Pack 1 peekSave accepted corrupt payload #${index}`,
        'peekSave reported ok:true for a corrupt/truncated/wrong-type payload.',
        { caseIndex: index, seam: 'peekSave' }));
      continue;
    }
    try {
      loadGame(storage, RUN_SLOT, ctx.sessionOptions);
      findings.push(makeFinding(1, 'save-corrupt-accepted',
        `Pack 1 loadGame accepted corrupt payload #${index}`,
        'loadGame restored a session from a corrupt/truncated/wrong-type payload.',
        { caseIndex: index, seam: 'loadGame' }));
    } catch (error) {
      if (isCrashError(error)) {
        findings.push(makeFinding(1, 'save-corrupt-crash',
          `Pack 1 loadGame crashed on corrupt payload #${index}`,
          `${error.constructor.name}: ${error.message}`,
          { caseIndex: index, seam: 'loadGame' }));
      } else {
        rejected += 1;
      }
    }
  }
  const junkValues = [null, undefined, 42, 'text', [], {},
    { format: 'roomofprey-checkpoint-v1' },
    { format: 'roomofprey-checkpoint-v1', version: 1, playtimeMs: 0 },
    { format: 'roomofprey-checkpoint-v1', version: 1, playtimeMs: 'x',
      checkpoint: { kind: 'room-checkpoint', version: 1, mapId: 105, route: 0 } }];
  let validateRejected = 0;
  for (const [index, junk] of junkValues.entries()) {
    try {
      const verdict = validateEnvelope(junk);
      if (verdict.ok) {
        findings.push(makeFinding(1, 'save-corrupt-accepted',
          `Pack 1 validateEnvelope accepted junk value #${index}`,
          'validateEnvelope reported ok:true for a non-save value.',
          { caseIndex: index, seam: 'validateEnvelope' }));
      } else {
        validateRejected += 1;
      }
    } catch (error) {
      findings.push(makeFinding(1, 'save-corrupt-crash',
        `Pack 1 validateEnvelope crashed on junk value #${index}`,
        `${error.constructor.name}: ${error.message}`,
        { caseIndex: index, seam: 'validateEnvelope' }));
    }
  }
  metrics.corruptProbes = {
    payloads: raws.length,
    loadGameRejected: rejected,
    validateValues: junkValues.length,
    validateRejected,
  };
}

/* ------------------------------------------------------------- Pack 1 fuzz -- */

function pack1InventoryContext(snap, mapRecord, ctx) {
  const occupied = snap.inventory
    .map((t, slot) => ({ t, slot }))
    .filter((e) => e.t !== null && e.t !== undefined);
  const unlockedRows = unlockedCharacters(snap, ctx.catalogs).map((c) => c.row);
  const pairs = [];
  for (const e of occupied) {
    for (const c of combinableWith(ctx.catalogs, snap, e.slot)) pairs.push({ a: e.slot, b: c.withSlot });
  }
  const disSlots = occupied.filter((e) => {
    try {
      const plan = disassemblyFor(ctx.catalogs, e.t);
      return plan && plan.outputs.some((v) => v !== -1);
    } catch {
      return false;
    }
  }).map((e) => e.slot);
  return { occupied, unlockedRows, pairs, disSlots, candidates: pack1EventCandidates(snap, mapRecord) };
}

function pack1InspectAction(session, ctx, rng, snap, candidates, mapRecord) {
  let point;
  if (candidates.length > 0 && rng() < 0.8) {
    const c = candidates[Math.floor(rng() * candidates.length)];
    point = c.rect ? pack1RandomPoint(c.rect, rng) : { ...c.point };
  } else {
    point = { x: Math.floor(rng() * 240), y: Math.floor(rng() * 400) };
  }
  inspectAt(session, point, snap, mapRecord, ctx.spriteDefs);
}

/** One valid facade action at an idle stop (qa-fuzz step policy, same rng order). */
function pack1ActionStep(session, ctx, rng, stepState) {
  const { step, midStep } = stepState;
  let roundtrips = stepState.roundtrips;
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) throw new Error(`expected idle at step ${step}, wait=${snap.wait}`);
  const mapRecord = ctx.mapsById.get(snap.mapId);
  const { occupied, unlockedRows, pairs, disSlots, candidates } = pack1InventoryContext(snap, mapRecord, ctx);
  const roll = rng() * 100;
  if (roll < 32 || candidates.length === 0) {
    pack1InspectAction(session, ctx, rng, snap, candidates, mapRecord);
  } else if (roll < 44 && occupied.length > 0 && candidates.length > 0) {
    const slot = occupied[Math.floor(rng() * occupied.length)].slot;
    const ev = candidates[Math.floor(rng() * candidates.length)].eventId;
    useItemOn(session, slot, ev);
  } else if (roll < 48 && occupied.length > 0) {
    pickUseSlot(session, occupied[Math.floor(rng() * occupied.length)].slot);
    clearUse(session);
  } else if (roll < 52 && unlockedRows.length > 0) {
    selectUseCharacter(session, snap, ctx.catalogs, unlockedRows[Math.floor(rng() * unlockedRows.length)]);
  } else if (roll < 62) {
    tryRoomEdge(session, snap);
  } else if (roll < 64 && snap.timer?.running && snap.timer.minutes > 0) {
    session.fireTimerExpiry();
  } else if ((step === midStep || roll < 67) && roundtrips < 1) {
    roundtrips += 1;
    const res = pack1CheckpointRoundtrip(session, ctx, `step-${step}`);
    if (res.boundary) return { session, boundary: res.boundary, roundtrips, checkpointDone: false };
    return { session: res.session, boundary: null, roundtrips, checkpointDone: true };
  } else if (roll < 73 && pairs.length > 0) {
    const p = pairs[Math.floor(rng() * pairs.length)];
    combineItems(session, ctx.catalogs, p.a, p.b);
  } else if (roll < 76 && disSlots.length > 0) {
    disassembleItem(session, ctx.catalogs, disSlots[Math.floor(rng() * disSlots.length)]);
  } else {
    session.tick();
    if (rng() < 0.5) session.didRender();
  }
  return { session, boundary: null, roundtrips, checkpointDone: false };
}

/** One seeded Pack 1 fuzz run (mirrors the `scripts/qa-fuzz.mjs` step policy). */
function runPack1Once(ctx, runSeed, steps) {
  const rng = mulberry32(runSeed);
  const mapsVisited = new Set();
  let session = new GameSession({ ...ctx.sessionOptions, clearCount: 0 });
  session.startNewGame();
  let prevEndings = [...session.getProfile().endings];
  let roundtrips = 0;
  const midStep = Math.max(1, Math.floor(steps / 2));
  const observe = (where) => {
    const snap = withPack1Profile(session, session.snapshot());
    const { issues, endings } = checkInvariants(snap, prevEndings);
    if (endings) prevEndings = endings;
    if (issues.length > 0) throw new Error(`invariant violated after ${where}: ${issues.join(' | ')}`);
    mapsVisited.add(snap.mapId);
    return snap;
  };
  const finish = (status, stepsTaken, boundary = null) => ({
    status,
    stepsTaken,
    boundary,
    hash: hashSnapshot(withPack1Profile(session, session.snapshot())),
    mapsVisited: [...mapsVisited].sort((a, b) => a - b),
    roundtrips,
  });
  try {
    const opening = drainPack1(session, ctx.catalogs, rng);
    if (!opening.idle) return finish('boundary', 0, opening.boundary);
    observe('opening');
    for (let step = 1; step <= steps; step += 1) {
      const acted = pack1ActionStep(session, ctx, rng, { step, midStep, roundtrips });
      session = acted.session;
      roundtrips = acted.roundtrips;
      if (acted.checkpointDone) prevEndings = [...session.getProfile().endings];
      if (acted.boundary) return finish('boundary', step, acted.boundary);
      const res = drainPack1(session, ctx.catalogs, rng);
      if (!res.idle) return finish('boundary', step, res.boundary);
      observe(`step-${step}`);
    }
    return finish('pass', steps);
  } catch (error) {
    let hash = null;
    try { hash = hashSnapshot(withPack1Profile(session, session.snapshot())); } catch { hash = null; }
    return {
      status: 'failed',
      stepsTaken: steps,
      boundary: null,
      hash,
      mapsVisited: [...mapsVisited].sort((a, b) => a - b),
      roundtrips,
      error: `${error.constructor.name}: ${error.message}`,
    };
  }
}

function runSeedFor(index) {
  return ((0x5eed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0) || 1;
}

function outcomeKey(outcome) {
  return [outcome.status, outcome.boundary ?? '', outcome.stepsTaken, outcome.hash ?? ''].join('|');
}

function pack1Fuzz(ctx, seedCount, stepCount, findings, metrics) {
  const seedsUsed = [];
  const boundaries = [];
  const allMaps = new Set();
  let compared = 0;
  let mismatched = 0;
  let failedRuns = 0;
  for (let i = 0; i < seedCount; i += 1) {
    const runSeed = runSeedFor(i);
    seedsUsed.push(runSeed);
    const first = runPack1Once(ctx, runSeed, stepCount);
    const second = runPack1Once(ctx, runSeed, stepCount);
    for (const run of [first, second]) {
      for (const m of run.mapsVisited) allMaps.add(m);
      if (run.boundary) boundaries.push(run.boundary);
    }
    for (const [label, run] of [['run1', first], ['run2', second]]) {
      if (run.status !== 'failed') continue;
      failedRuns += 1;
      const isInvariant = typeof run.error === 'string' && run.error.includes('invariant violated');
      findings.push(makeFinding(1, isInvariant ? 'fuzz-invariant-violation' : 'fuzz-run-error',
        `Pack 1 fuzz ${label} failed for seed ${runSeed}`,
        run.error,
        { seed: runSeed, run: label }));
    }
    compared += 1;
    if (outcomeKey(first) !== outcomeKey(second)) {
      mismatched += 1;
      findings.push(makeFinding(1, 'fuzz-nondeterminism',
        `Pack 1 fuzz is nondeterministic for seed ${runSeed}`,
        `run1 outcome ${outcomeKey(first)} != run2 outcome ${outcomeKey(second)} at equal seed.`,
        { seed: runSeed, run1: outcomeKey(first), run2: outcomeKey(second) }));
    }
  }
  metrics.fuzz = {
    seedsUsed,
    stepsPerRun: stepCount,
    compared,
    mismatched,
    failedRuns,
    boundaries: [...new Set(boundaries)],
    mapsVisited: [...allMaps].sort((a, b) => a - b),
  };
}

/**
 * Pack 1 Node invariants: save/load round-trip & idempotence,
 * corrupt-payload probes, then seeded model fuzzing (each seed run
 * twice for determinism). Returns `{ ok, status, metrics, findings }`.
 */
export function runPack1NodeInvariants({ root, seeds = 5, steps = 60 } = {}) {
  const findings = [];
  const { rootDir, seedCount, stepCount } = normalizeArgs({ root, seeds, steps });
  const metrics = { pack: 1, seeds: seedCount, steps: stepCount };
  try {
    const loaded = loadPack1World(rootDir);
    if (loaded.missing) {
      metrics.missingFiles = loaded.missing;
      findings.push(makeFinding(1, 'assets-blocked',
        'Pack 1 invariants blocked: staged assets missing',
        `missing under ${rootDir}: ${loaded.missing.join(', ')}. Regenerate with the extraction pipeline, then re-run.`,
        { missingFiles: loaded.missing }, 'warning'));
      return finishResult(findings, metrics, 'blocked');
    }
    metrics.assets = { maps: loaded.mapCount, linkedTextEntries: loaded.linkedTextCount };
    const roundtrip = pack1RoundTrip(loaded.ctx, findings, metrics);
    pack1CorruptProbes(roundtrip.raw1, loaded.ctx, findings, metrics);
    pack1Fuzz(loaded.ctx, seedCount, stepCount, findings, metrics);
    return finishResult(findings, metrics);
  } catch (error) {
    findings.push(makeFinding(1, 'runner-error',
      'Pack 1 invariants runner failed unexpectedly',
      `${error.constructor.name}: ${error.message}`));
    return { ok: false, status: 'error', metrics, findings };
  }
}

/* ------------------------------------------------------------ Pack 2 world -- */

const PACK2_REQUIRED_FILES = Object.freeze([
  'public/assets2/maps.json',
  'public/assets2/content.json',
  'public/assets2/manifest.json',
]);

/** Load the staged Pack 2 scenario + content (same join as the host boot). */
function loadPack2World(rootDir) {
  const missing = PACK2_REQUIRED_FILES.filter((rel) => !existsSync(join(rootDir, rel)));
  if (missing.length > 0) return { missing };
  const scenario = loadRoP2Scenario(readJson(rootDir, 'public/assets2/maps.json'));
  const content = loadRoP2Content(readJson(rootDir, 'public/assets2/content.json'));
  const manifest = readJson(rootDir, 'public/assets2/manifest.json');
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({
      ...scene,
      id: scene.sceneId,
      conditions: scene.conditions,
      functions: scene.functions,
      strings: scene.strings,
    });
  }
  const imageDimensions = new Map();
  const imagesById = new Map((manifest.images || []).map((im) => [im.id, im]));
  for (const record of manifest.records || []) {
    const match = /^mt\/IMG_M_(\d+)$/.exec(record.name || '');
    if (!match) continue;
    const first = imagesById.get((record.imageIds || [])[0]);
    if (first) imageDimensions.set(Number(match[1]), { w: first.width, h: first.height });
  }
  const world = { scenario, content, maps, imageDimensions };
  return {
    world,
    mapCount: scenario.mapCount,
    sceneCount: scenario.sceneCount,
    contentItems: content.itemById?.size ?? null,
  };
}

/** Session RNG in the native `UM_Rand(lo,hi)` inclusive shape, seeded by mulberry32. */
function mulberrySessionRng(seed) {
  const next = mulberry32(seed);
  return (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
}

function newPack2Session(world, seed) {
  return new RoP2GameSession({
    maps: world.maps,
    sprites: [],
    imageDimensions: world.imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
    rng: mulberrySessionRng(seed),
  });
}

/**
 * Drain a Pack 2 session to room idle through the legal facade only:
 * dialogue -> advance, popup -> dismiss, select -> seeded choice,
 * credits -> `resolveCredits()`, everything else -> `tick()`.
 * Minigame / gameover waits are terminal boundaries, returned honestly.
 */
function drainPack2(session, rng) {
  let steps = 0;
  let consumed = 0;
  for (;;) {
    if (steps++ > PACK2_DRAIN_BUDGET) {
      throw new Error(`drain stall: wait=${session.wait} map=${session.mapId} queue=${session.funcQueue.length}`);
    }
    if (session.error) throw new Error(`drain halt: ${session.error.message}`);
    switch (session.wait) {
      case 'dialogue':
        consumed += 1;
        session.advanceDialogue();
        break;
      case 'popup':
        consumed += 1;
        session.dismissPopup();
        break;
      case 'select': {
        consumed += 1;
        const count = Math.max(1, session.select?.options?.length ?? 1);
        session.respondSelect(Math.floor(rng() * count));
        break;
      }
      case 'minigame':
        return { idle: false, boundary: 'minigame', consumed };
      case 'gameover':
        return { idle: false, boundary: 'gameover', consumed };
      case 'credits':
        session.resolveCredits();
        consumed += 1;
        break;
      case null:
        if (session.funcQueue.length === 0) return { idle: true, consumed };
        session.tick();
        break;
      default:
        session.tick();
    }
  }
}

function pack2HotspotIds(world, session) {
  const ids = new Set();
  for (const door of session.game.doors || []) {
    if (door && Number.isInteger(door.eventId) && door.eventId > 0) ids.add(door.eventId);
  }
  for (const zone of session.game.zones || []) {
    if (zone && zone.enabled !== false && Number.isInteger(zone.eventId)) ids.add(zone.eventId);
  }
  const scene = world.scenario.byScene.get(session.mapId);
  for (const sprite of scene?.sprites || []) {
    if (Number.isInteger(sprite.eventId)) ids.add(sprite.eventId);
  }
  return [...ids];
}

const PACK2_BANK_FIELDS = Object.freeze([
  'eventBytes', 'charBytes', 'keywordBytes', 'profileSwitchBytes', 'selectBytes',
  'situBytes', 'eachMapSituBytes', 'doorSwitchBytes', 'npcBytes',
  'passCharBytes', 'listUpCharBytes',
]);

function isU8(value) {
  return Number.isInteger(value) && value >= 0 && value <= 255;
}

function pack2InventoryIssues(inventory) {
  const issues = [];
  if (!Array.isArray(inventory) || inventory.length > 12) {
    issues.push('inventory-shape: over capacity 12');
    return issues;
  }
  for (const slot of inventory) {
    if (slot === null || slot === undefined) { issues.push('inventory-hole: empty slot in dense bag'); break; }
    if (!isU8(slot)) { issues.push(`inventory-range: item ${slot} outside u8`); break; }
  }
  return issues;
}

function pack2BankIssues(session) {
  const issues = [];
  for (const field of PACK2_BANK_FIELDS) {
    const bank = session.game[field];
    if (bank === undefined) continue;
    if (!Array.isArray(bank) || !bank.every(isU8)) {
      issues.push(`bank-width: ${field} not u8 bytes`);
      break;
    }
  }
  return issues;
}

function pack2EndingsIssues(endings, prevEndings) {
  const issues = [];
  if (!Array.isArray(endings) || !prevEndings) return issues;
  for (let i = 0; i < endings.length; i += 1) {
    if ((prevEndings[i] & ~endings[i] & 0xff) !== 0) {
      issues.push('profile-relock: ending bit cleared (unlocks must be monotonic)');
      break;
    }
  }
  return issues;
}

/** Pack 2 domain invariants over a live snapshot + game state. */
function pack2InvariantIssues(session, snap, prevEndings) {
  const issues = [];
  if (snap.error != null) issues.push(`vm-error: ${snap.error?.message ?? 'unknown halt'}`);
  if (!Array.isArray(snap.queue) || !snap.queue.every((v) => Number.isInteger(v) && v >= 0)) {
    issues.push('queue-shape: queue must hold integer ids');
  }
  issues.push(...pack2InventoryIssues(snap.inventory));
  issues.push(...pack2BankIssues(session));
  if (!isFiniteNum(snap.camera?.x) || !isFiniteNum(snap.camera?.y)) issues.push('camera-nonfinite');
  if (!isFiniteNum(snap.cursor?.x) || !isFiniteNum(snap.cursor?.y)) issues.push('cursor-nonfinite');
  const vp = snap.viewport;
  if (vp != null && (!isFiniteNum(vp.dims?.w) || !isFiniteNum(vp.dims?.h))) {
    issues.push('camera-nonfinite: viewport not finite');
  }
  const endings = Array.isArray(session.profile?.endings) ? [...session.profile.endings] : null;
  issues.push(...pack2EndingsIssues(endings, prevEndings));
  return { issues, endings };
}

/** Normalized persistent-bank view for checkpoint equality (npc bank at full width). */
function pack2BankView(session) {
  const g = session.game;
  return {
    mapId: session.mapId,
    eventBytes: [...(g.eventBytes || [])],
    charBytes: [...(g.charBytes || [])],
    keywordBytes: [...(g.keywordBytes || [])],
    profileSwitchBytes: [...(g.profileSwitchBytes || [])],
    selectBytes: [...(g.selectBytes || [])],
    situBytes: [...(g.situBytes || [])],
    doorSwitchBytes: [...(g.doorSwitchBytes || [])],
    npcBytes: npcSwitchBank(g),
    passCharBytes: [...(g.passCharBytes || [])],
    listUpCharBytes: [...(g.listUpCharBytes || [])],
    itemSlots: [...(g.itemSlots || [])],
    heroChar: g.heroChar ?? 0,
    clearCount: g.clearCount,
    endings: [...session.profile.endings],
  };
}

/* --------------------------------------------------------- Pack 2 codecs --- */

/** Populated Pack 2 run-state fixture covering every `RUN_SAVE_FIELDS` lane. */
function pack2RunFixture() {
  return {
    digitKey0: [1, 2, 3],
    analogKey0: [4, 5, 6, 7],
    mapId: 42,
    mapTitleIdx: 9,
    miniMapIdx: 3,
    heroChar: 2,
    teamIdx: 1,
    clearCount: 0,
    compPercent: 37,
    charBytes: [0xe4, 0x1b, 0x93],
    keywordBytes: Array.from({ length: 42 }, (_, i) => (i * 37 + 11) & 0xff),
    profileSwitchBytes: Array.from({ length: 23 }, (_, i) => (i * 91 + 7) & 0xff),
    selectBytes: Array.from({ length: 11 }, (_, i) => (i * 53 + 3) & 0xff),
    eventBytes: Array.from({ length: 51 }, (_, i) => (i * 29 + 5) & 0xff),
    npcBytes: Array.from({ length: 251 }, (_, i) => (i * 17 + 1) & 0xff),
    doorBytes: Array.from({ length: 63 }, (_, i) => (i * 43 + 2) & 0xff),
    passCharBytes: [0x90, 0x12, 0x34],
    situBytes: [1, 2, 4, 8, 16],
    eachMapSituBytes: [0xff, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20],
    keywordAccessStatus: [0, 1, 2, 3],
    listUpCharBytes: [0x55, 0xaa, 0x0f],
    showHero: 0x0105,
    timerRemainingMs: 123456,
    playTimeMs: 987654,
    rankTimeMs: 555000,
    timerTickTime: -1,
    timerTickEvtNum: 12,
  };
}

function firstByteDiff(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    if (a[i] !== b[i]) return i;
  }
  return a.length === b.length ? -1 : n;
}

/**
 * Pack 2 native-record codec round-trips on populated state:
 * run ("at") / item ("ia") / option ("sob") semantic equality,
 * byte idempotence by plain-loop comparison, both `applyLoad` /
 * `applyItemLoad` modes, the `-1` answer-store sentinel, the
 * clearCount==1 rank copy, and short-bank zero padding.
 */
function pack2CodecTests(findings, metrics) {
  const results = {};
  const fixture = pack2RunFixture();
  const uncovered = RUN_SAVE_FIELDS.map((f) => f.name).filter((name) => !(name in fixture));
  results.runFixtureCoversAllFields = uncovered.length === 0;
  if (uncovered.length > 0) {
    findings.push(makeFinding(2, 'save-roundtrip-mismatch',
      'Pack 2 run fixture does not cover every record field',
      `uncovered RUN_SAVE_FIELDS: ${uncovered.join(', ')}.`,
      { uncovered }));
  }
  const runBytes = encodeRunSave(fixture);
  results.runBytes = runBytes.length;
  const decoded = decodeRunSave(runBytes);
  const fieldDiffs = Object.keys(fixture).filter((k) => !stableEq(decoded[k], fixture[k]));
  results.runFieldDiffs = fieldDiffs;
  if (runBytes.length !== RUN_SAVE_BYTES || fieldDiffs.length > 0) {
    findings.push(makeFinding(2, 'save-roundtrip-mismatch',
      'Pack 2 run-record decode(encode(S)) differs from S',
      `length ${runBytes.length} (expected ${RUN_SAVE_BYTES}); differing fields: ${fieldDiffs.join(', ') || 'none'}.`,
      { fieldDiffs }));
  }
  const runBytes2 = encodeRunSave(decoded);
  results.runByteIdempotent = bytesEqual(runBytes, runBytes2);
  if (!results.runByteIdempotent) {
    findings.push(makeFinding(2, 'save-byte-idempotence',
      'Pack 2 run record is not byte-idempotent',
      `encode(decode(bytes)) first differs at byte ${firstByteDiff(runBytes, runBytes2)}.`,
      { byteOffset: firstByteDiff(runBytes, runBytes2) }));
  }
  const full = {};
  applyLoad(full, runBytes, { full: true });
  results.applyLoadFullMapId = full.mapId === fixture.mapId && stableEq(full.eventBytes, fixture.eventBytes);
  if (!results.applyLoadFullMapId) {
    findings.push(makeFinding(2, 'save-roundtrip-mismatch',
      'Pack 2 applyLoad(full) did not install the run record',
      `mapId ${full.mapId} (expected ${fixture.mapId}); eventBytes equal: ${stableEq(full.eventBytes, fixture.eventBytes)}.`,
      { mapId: full.mapId }));
  }
  const restart = {
    mapId: 99, eventBytes: [9, 9], clearCount: 7, compPercent: 1,
    keywordBytes: [1], profileSwitchBytes: [2], listUpCharBytes: [3], showHero: 2,
  };
  applyLoad(restart, runBytes, { full: false });
  const carryOk = RESTART_CARRYOVER_FIELDS.every((name) => stableEq(restart[name], fixture[name]));
  const keptOk = restart.mapId === 99 && stableEq(restart.eventBytes, [9, 9]);
  results.applyLoadRestart = carryOk && keptOk;
  if (!results.applyLoadRestart) {
    findings.push(makeFinding(2, 'save-roundtrip-mismatch',
      'Pack 2 applyLoad(restart) carry-over set is wrong',
      `carry-over fields restored: ${carryOk}; non-carry-over lanes kept: ${keptOk}.`,
      { carryOk, keptOk }));
  }
  const sentinel = { ...fixture, digitKey0: [-1, -1, -1], analogKey0: [-1, -1, -1, -1] };
  const sentinelTarget = {};
  applyLoad(sentinelTarget, encodeRunSave(sentinel), { full: true });
  results.sentinelRoundTrip = stableEq(sentinelTarget.digitKey0, [-1, -1, -1])
    && stableEq(sentinelTarget.analogKey0, [-1, -1, -1, -1]);
  if (!results.sentinelRoundTrip) {
    findings.push(makeFinding(2, 'save-roundtrip-mismatch',
      'Pack 2 answer-store -1 sentinel did not survive applyLoad',
      `digitKey0 ${JSON.stringify(sentinelTarget.digitKey0)}; analogKey0 ${JSON.stringify(sentinelTarget.analogKey0)}.`,
      { digitKey0: sentinelTarget.digitKey0, analogKey0: sentinelTarget.analogKey0 }));
  }
  const rankDecoded = decodeRunSave(encodeRunSave({ ...fixture, clearCount: 1, playTimeMs: 1000, rankTimeMs: 9999 }));
  results.rankCopy = rankDecoded.rankTimeMs === 1000;
  if (!results.rankCopy) {
    findings.push(makeFinding(2, 'save-roundtrip-mismatch',
      'Pack 2 clearCount==1 rank copy missing',
      `decoded rankTimeMs ${rankDecoded.rankTimeMs} (expected clamped playTimeMs 1000).`,
      { rankTimeMs: rankDecoded.rankTimeMs }));
  }
  const shortDecoded = decodeRunSave(encodeRunSave({ ...fixture, eventBytes: [1, 2, 3], charBytes: [9] }));
  results.shortBankPadded = stableEq(shortDecoded.eventBytes.slice(0, 3), [1, 2, 3])
    && shortDecoded.eventBytes.length === 51
    && bytesEqual(encodeRunSave({ ...fixture, eventBytes: [1, 2, 3], charBytes: [9] }),
      encodeRunSave(shortDecoded));
  if (!results.shortBankPadded) {
    findings.push(makeFinding(2, 'save-byte-idempotence',
      'Pack 2 short-bank zero padding is not stable',
      'a short bank did not decode to its zero-padded full width with stable re-encoding.'));
  }
  pack2SmallRecordTests(findings, results);
  metrics.codec = results;
}

function pack2SmallRecordTests(findings, results) {
  const itemState = { itemSlots: [0, 12, 34, 130, 131, 199, 77], collSwitch: 1 };
  const itemBytes = encodeItemSave(itemState);
  const itemDecoded = decodeItemSave(itemBytes);
  results.itemEqual = itemBytes.length === ITEM_SAVE_BYTES && stableEq(itemDecoded, itemState);
  results.itemByteIdempotent = bytesEqual(itemBytes, encodeItemSave(itemDecoded));
  if (!results.itemEqual || !results.itemByteIdempotent) {
    findings.push(makeFinding(2, 'save-roundtrip-mismatch',
      'Pack 2 item-record round-trip failed',
      `semantic equal: ${results.itemEqual}; byte idempotent: ${results.itemByteIdempotent}.`,
      { itemEqual: results.itemEqual, itemByteIdempotent: results.itemByteIdempotent }));
  }
  const itemFull = { itemSlots: [1, 2], collSwitch: 0 };
  applyItemLoad(itemFull, itemBytes, { full: true });
  const itemRestart = { itemSlots: [12, 130, 77, 132, 199], collSwitch: 0 };
  applyItemLoad(itemRestart, itemBytes, { full: false });
  results.applyItemLoad = stableEq(itemFull, itemState)
    && stableEq(itemRestart.itemSlots, [130, 132])
    && itemRestart.collSwitch === 1;
  if (!results.applyItemLoad) {
    findings.push(makeFinding(2, 'save-roundtrip-mismatch',
      'Pack 2 applyItemLoad modes are wrong',
      `full: ${JSON.stringify(itemFull)}; restart: ${JSON.stringify(itemRestart)} (expected keep [130,132], collSwitch 1).`,
      { full: itemFull, restart: itemRestart }));
  }
  const optProfile = { options: [3, 1, 1, 4, 0, 1, 0], endings: [8, 0, 2, 128], smsAgreeCount: 5 };
  const optBytes = encodeOptionSave(optProfile);
  const optDecoded = decodeOptionSave(optBytes);
  results.optionEqual = optBytes.length === OPTION_SAVE_BYTES && stableEq(optDecoded, optProfile);
  results.optionByteIdempotent = bytesEqual(optBytes, encodeOptionSave(optDecoded));
  if (!results.optionEqual || !results.optionByteIdempotent) {
    findings.push(makeFinding(2, 'save-roundtrip-mismatch',
      'Pack 2 option-record round-trip failed',
      `semantic equal: ${results.optionEqual}; byte idempotent: ${results.optionByteIdempotent}.`,
      { optionEqual: results.optionEqual, optionByteIdempotent: results.optionByteIdempotent }));
  }
}

/**
 * Pack 2 corrupt-payload safety. The codec contract is fail-closed:
 * truncated / oversized / wrong-type records must throw TypeError or
 * RangeError. Silent acceptance, or any other error escaping, is a
 * defect. (Pack 1 differs: its envelope seams must reject cleanly.)
 */
function pack2CorruptCodecTests(findings, metrics) {
  const fixtureBytes = encodeRunSave(pack2RunFixture());
  const itemBytes = encodeItemSave({ itemSlots: [12, 130], collSwitch: 1 });
  const badItem = Uint8Array.from(itemBytes);
  badItem[0] = 200;
  badItem[1] = 0;
  const cases = [
    ['decodeRunSave truncated', () => decodeRunSave(fixtureBytes.slice(0, 100))],
    ['decodeRunSave oversized', () => decodeRunSave(new Uint8Array(RUN_SAVE_BYTES + 1))],
    ['decodeRunSave null', () => decodeRunSave(null)],
    ['decodeRunSave string', () => decodeRunSave('abcd')],
    ['decodeRunSave object', () => decodeRunSave({})],
    ['decodeItemSave truncated', () => decodeItemSave(itemBytes.slice(0, 10))],
    ['decodeItemSave item type 200', () => decodeItemSave(badItem)],
    ['decodeOptionSave truncated', () => decodeOptionSave(new Uint8Array(5))],
    ['decodeOptionSave null', () => decodeOptionSave(null)],
    ['applyLoad missing full flag', () => applyLoad({}, fixtureBytes, {})],
    ['applyItemLoad missing full flag', () => applyItemLoad({}, itemBytes, {})],
    ['encodeRunSave null state', () => encodeRunSave(null)],
    ['encodeItemSave bad slot', () => encodeItemSave({ itemSlots: [999], collSwitch: 0 })],
    ['encodeOptionSave short options', () => encodeOptionSave({ options: [1, 2], endings: [0, 0, 0, 0], smsAgreeCount: 0 })],
  ];
  let failClosed = 0;
  for (const [name, fn] of cases) {
    try {
      fn();
      findings.push(makeFinding(2, 'save-corrupt-accepted',
        `Pack 2 corrupt case was silently accepted: ${name}`,
        'the codec returned normally for a truncated/wrong-type/out-of-domain record instead of failing closed.'));
    } catch (error) {
      if (error instanceof TypeError || error instanceof RangeError) {
        failClosed += 1;
      } else {
        findings.push(makeFinding(2, 'save-corrupt-crash',
          `Pack 2 corrupt case crashed unexpectedly: ${name}`,
          `${error.constructor.name}: ${error.message}`));
      }
    }
  }
  metrics.corruptCodec = { cases: cases.length, failClosed };
}

/**
 * Pack 2 session checkpoint round-trip: export -> import into a fresh
 * session -> export must be a byte fixed point (the loader-frame
 * contract), banks must survive, and the live game must encode
 * through the native run codec byte-idempotently.
 */
function pack2CheckpointTest(world, findings, metrics) {
  const session = newPack2Session(world, 0xc0ffee);
  session.loadMap(0);
  const drained = drainPack2(session, mulberry32(0xc0ffee));
  metrics.checkpointOpening = drained.idle ? 'idle' : `boundary:${drained.boundary}`;
  if (!drained.idle) {
    findings.push(makeFinding(2, 'roundtrip-skipped',
      'Pack 2 checkpoint test skipped: opening reached a boundary',
      `opening drain stopped at ${drained.boundary}; the checkpoint fixed-point test needs a room-idle stop.`,
      { boundary: drained.boundary }, 'warning'));
    return;
  }
  const liveBytes = encodeRunSave({ ...session.game, mapId: session.mapId });
  const liveBytes2 = encodeRunSave(decodeRunSave(liveBytes));
  metrics.liveRunCodecByteIdempotent = bytesEqual(liveBytes, liveBytes2)
    && decodeRunSave(liveBytes).mapId === session.mapId;
  if (!metrics.liveRunCodecByteIdempotent) {
    findings.push(makeFinding(2, 'save-byte-idempotence',
      'Pack 2 live game run-codec encoding is not byte-idempotent',
      `first byte difference at ${firstByteDiff(liveBytes, liveBytes2)}; decoded mapId ${decodeRunSave(liveBytes).mapId} vs live ${session.mapId}.`,
      { byteOffset: firstByteDiff(liveBytes, liveBytes2) }));
  }
  const cp1 = session.exportCheckpoint();
  const restored = newPack2Session(world, 0xc0ffee);
  restored.importCheckpoint(JSON.parse(JSON.stringify(cp1)));
  const cp2 = restored.exportCheckpoint();
  metrics.checkpointByteIdempotent = JSON.stringify(cp1) === JSON.stringify(cp2);
  if (!metrics.checkpointByteIdempotent) {
    findings.push(makeFinding(2, 'save-byte-idempotence',
      'Pack 2 checkpoint is not a fixed point under export/import',
      'export -> import -> export changed the checkpoint bytes (loader-frame contract).'));
  }
  const banksEqual = stableEq(pack2BankView(session), pack2BankView(restored));
  metrics.checkpointBanksEqual = banksEqual;
  if (!banksEqual) {
    findings.push(makeFinding(2, 'save-roundtrip-mismatch',
      'Pack 2 checkpoint round-trip changed persistent banks',
      'normalized bank view differs after export/import into a fresh session.'));
  }
}

/* ------------------------------------------------------------- Pack 2 fuzz -- */

function runPack2Once(world, runSeed, steps) {
  const rng = mulberry32(runSeed);
  let session = newPack2Session(world, runSeed);
  session.loadMap(0);
  let prevEndings = [...session.profile.endings];
  const scenesVisited = new Set();
  const midStep = Math.max(1, Math.floor(steps / 2));
  let midpointDone = false;
  const observe = (where) => {
    const snap = session.snapshot();
    const { issues, endings } = pack2InvariantIssues(session, snap, prevEndings);
    if (endings) prevEndings = endings;
    if (issues.length > 0) throw new Error(`invariant violated after ${where}: ${issues.join(' | ')}`);
    scenesVisited.add(snap.mapId);
    return snap;
  };
  const finish = (status, stepsTaken, boundary = null) => ({
    status,
    stepsTaken,
    boundary,
    key: stableStringify(pack2BankView(session)),
    scenesVisited: [...scenesVisited].sort((a, b) => a - b),
  });
  try {
    const opening = drainPack2(session, rng);
    if (!opening.idle) return finish('boundary', 0, opening.boundary);
    observe('opening');
    for (let step = 1; step <= steps; step += 1) {
      if (step === midStep && !midpointDone) {
        midpointDone = true;
        const before = pack2BankView(session);
        const cp = session.exportCheckpoint();
        const restored = newPack2Session(world, runSeed);
        restored.importCheckpoint(JSON.parse(JSON.stringify(cp)));
        if (!stableEq(pack2BankView(restored), before)) {
          throw new Error(`checkpoint mismatch at step ${step}: bank view changed across save/load`);
        }
        session = restored;
        prevEndings = [...session.profile.endings];
      }
      const roll = rng() * 100;
      const hotspots = pack2HotspotIds(world, session);
      if (roll < 45 && hotspots.length > 0) {
        session.inspect(hotspots[Math.floor(rng() * hotspots.length)]);
      } else if (roll < 65) {
        session.moveEdge(1 + Math.floor(rng() * 4));
      } else if (roll < 75 && session.game.itemSlots.length > 0) {
        session.selectUseSlot(Math.floor(rng() * session.game.itemSlots.length));
      } else {
        session.tick();
      }
      const res = drainPack2(session, rng);
      if (!res.idle) return finish('boundary', step, res.boundary);
      observe(`step-${step}`);
    }
    return finish('pass', steps);
  } catch (error) {
    let key = null;
    try { key = stableStringify(pack2BankView(session)); } catch { key = null; }
    return {
      status: 'failed',
      stepsTaken: steps,
      boundary: null,
      key,
      scenesVisited: [...scenesVisited].sort((a, b) => a - b),
      error: `${error.constructor.name}: ${error.message}`,
    };
  }
}

function pack2OutcomeKey(outcome) {
  return [outcome.status, outcome.boundary ?? '', outcome.stepsTaken, outcome.key ?? ''].join('|');
}

function pack2Fuzz(world, seedCount, stepCount, findings, metrics) {
  const seedsUsed = [];
  const boundaries = [];
  const allScenes = new Set();
  let compared = 0;
  let mismatched = 0;
  let failedRuns = 0;
  for (let i = 0; i < seedCount; i += 1) {
    const runSeed = runSeedFor(i);
    seedsUsed.push(runSeed);
    const first = runPack2Once(world, runSeed, stepCount);
    const second = runPack2Once(world, runSeed, stepCount);
    for (const run of [first, second]) {
      for (const m of run.scenesVisited) allScenes.add(m);
      if (run.boundary) boundaries.push(run.boundary);
    }
    for (const [label, run] of [['run1', first], ['run2', second]]) {
      if (run.status !== 'failed') continue;
      failedRuns += 1;
      let kind = 'fuzz-run-error';
      if (typeof run.error === 'string' && run.error.includes('invariant violated')) kind = 'fuzz-invariant-violation';
      else if (typeof run.error === 'string' && run.error.includes('checkpoint mismatch')) kind = 'save-roundtrip-mismatch';
      findings.push(makeFinding(2, kind,
        `Pack 2 fuzz ${label} failed for seed ${runSeed}`,
        run.error,
        { seed: runSeed, run: label }));
    }
    compared += 1;
    if (pack2OutcomeKey(first) !== pack2OutcomeKey(second)) {
      mismatched += 1;
      findings.push(makeFinding(2, 'fuzz-nondeterminism',
        `Pack 2 fuzz is nondeterministic for seed ${runSeed}`,
        'two runs at equal seed diverged (status/boundary/steps/bank-view).',
        { seed: runSeed, run1: pack2OutcomeKey(first).slice(0, 80), run2: pack2OutcomeKey(second).slice(0, 80) }));
    }
  }
  metrics.fuzz = {
    seedsUsed,
    stepsPerRun: stepCount,
    compared,
    mismatched,
    failedRuns,
    boundaries: [...new Set(boundaries)],
    scenesVisited: [...allScenes].sort((a, b) => a - b),
  };
}

/**
 * Pack 2 Node invariants: native-record codec round-trips &
 * idempotence, corrupt-record fail-closed probes, the session
 * checkpoint fixed point, then seeded model fuzzing (each seed run
 * twice for determinism). Returns `{ ok, status, metrics, findings }`.
 */
export function runPack2NodeInvariants({ root, seeds = 5, steps = 60 } = {}) {
  const findings = [];
  const { rootDir, seedCount, stepCount } = normalizeArgs({ root, seeds, steps });
  const metrics = { pack: 2, seeds: seedCount, steps: stepCount };
  try {
    const loaded = loadPack2World(rootDir);
    if (loaded.missing) {
      metrics.missingFiles = loaded.missing;
      findings.push(makeFinding(2, 'assets-blocked',
        'Pack 2 invariants blocked: staged assets missing',
        `missing under ${rootDir}: ${loaded.missing.join(', ')}. Stage them (node scripts/stage-rop2-pack.mjs), then re-run.`,
        { missingFiles: loaded.missing }, 'warning'));
      return finishResult(findings, metrics, 'blocked');
    }
    metrics.assets = {
      rooms: loaded.mapCount,
      scenes: loaded.sceneCount,
      contentItems: loaded.contentItems,
    };
    pack2CodecTests(findings, metrics);
    pack2CorruptCodecTests(findings, metrics);
    pack2CheckpointTest(loaded.world, findings, metrics);
    pack2Fuzz(loaded.world, seedCount, stepCount, findings, metrics);
    return finishResult(findings, metrics);
  } catch (error) {
    findings.push(makeFinding(2, 'runner-error',
      'Pack 2 invariants runner failed unexpectedly',
      `${error.constructor.name}: ${error.message}`));
    return { ok: false, status: 'error', metrics, findings };
  }
}
