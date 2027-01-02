/** Method 3 node invariants for Packs 3 & 4 (parity suite, no browser).
 *
 * Two layers per pack, both over the REAL shipped code and assets:
 *  - save/load round-trip + second-round idempotence on non-trivial
 *    populated state, plus fail-closed corrupt/truncated/garbage probes
 *    (expected TypeError/RangeError validation throws are passes; silent
 *    acceptance or any other error type is a defect);
 *  - seeded model fuzzing: a deterministic mulberry32 drives the real
 *    game session through valid actions only (waits are resolved through
 *    the session's own seams), asserting finite camera/cursor/timers,
 *    u8 banks, a valid bag and queue, and zero VM errors after every
 *    action, a midpoint save/load round-trip, and 2-run hash determinism.
 *
 * Byte comparisons always use plain index loops (never deepEqual on
 * TypedArrays). Findings follow `report-schema.mjs:createFinding`.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createFinding } from './report-schema.mjs';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import {
  PROFILE_SAVE_FIELDS, RUN_SAVE_FIELDS, PROFILE_SAVE_BYTES, RUN_SAVE_BYTES, ITEM_SAVE_BYTES,
  ROP3_PLAYTIME_CLAMP_MS, defaultProfileSave, encodeProfileSave, decodeProfileSave,
  encodeRunSave, decodeRunSave, encodeItemSave, decodeItemSave,
  encodeRoP3CheckpointLanes, decodeRoP3CheckpointLanes, applyLoad, applyItemLoad,
} from '../../../src/packs/rop3/domain/saves.js';
import { diffRoP3Checkpoint } from '../../../src/packs/rop3/domain/checkpoint.js';
import { loadRoP3Scenario } from '../../../src/packs/rop3/domain/scenario.js';
import { loadRoP3Catalogs, loadRoP3Content } from '../../../src/packs/rop3/domain/data/catalogs.js';
import { ROP3_PACK } from '../../../src/game/packs/rop3-pack.js';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';
import {
  ROP4_RUN_FORMAT, ROP4_PROFILE_FORMAT, ROP4_COSTUME_FORMAT,
  saveRoP4Slot, loadRoP4Slot, saveRoP4Profile, loadRoP4Profile,
  saveRoP4Costume, loadRoP4Costume, diffRoP4Checkpoint,
  rop4SlotKey, rop4ProfileKey, rop4CostumeKey,
} from '../../../src/packs/rop4/application/save.js';
import { loadRoP4Scenario } from '../../../src/packs/rop4/domain/scenario.js';
import { buildObjectTables4 } from '../../../src/packs/rop4/domain/object-state.js';
import { loadRoP4Content } from '../../../src/packs/rop4/domain/data/catalogs.js';
import { loadRoP4TextBanks } from '../../../src/packs/rop4/domain/data/text-banks.js';
import { ROP4_PACK } from '../../../src/game/packs/rop4-pack.js';

const METHOD = 'invariants';

/* ------------------------------------------------------------ utilities -- */

/** Deterministic PRNG (mulberry32): same seed, same action stream. */
function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rand, n) {
  return Math.floor(rand() * n);
}

/** FNV-1a 32-bit fingerprint of a stable snapshot subset (hex string). */
function fnv1aHex(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Plain index-loop byte equality for Uint8Array / plain arrays. */
function bytesEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function arrEqual(a, b) {
  return bytesEqual(a, b);
}

/** First index holding a non-u8 value, or -1 when the array is clean. */
function firstBadU8(arr) {
  for (let i = 0; i < arr.length; i += 1) {
    if (!Number.isInteger(arr[i]) || arr[i] < 0 || arr[i] > 255) return i;
  }
  return -1;
}

function readJson(root, rel) {
  return JSON.parse(readFileSync(join(root, rel), 'utf8'));
}

function addFinding(findings, pack, kind, severity, title, detail, extra) {
  findings.push(createFinding({
    pack, method: METHOD, kind, severity, title, detail,
    location: null, reproducer: null, extra: extra ?? null,
  }));
}

/** Run `fn` and classify its throw: codec validation throws are expected. */
function probeThrow(fn) {
  try {
    fn();
    return { threw: false, errorName: null, expected: false, message: '' };
  } catch (error) {
    const errorName = error?.constructor?.name ?? typeof error;
    const expected = errorName === 'TypeError' || errorName === 'RangeError';
    return { threw: true, errorName, expected, message: String(error?.message ?? error) };
  }
}

function finalize(pack, findings, metrics, harnessFailed) {
  let defects = 0;
  for (const f of findings) if (f.severity === 'defect') defects += 1;
  const ok = defects === 0 && !harnessFailed;
  const status = harnessFailed ? 'error' : (findings.length > 0 ? 'findings' : 'ok');
  return { pack, method: METHOD, ok, status, metrics, findings };
}

function errorDetail(error) {
  return `${error?.constructor?.name ?? typeof error}: ${String(error?.message ?? error)}`;
}

/* ------------------------------------------------- Pack 3 codec inputs -- */

function randomBank(rand, width) {
  const bank = new Array(width);
  for (let i = 0; i < width; i += 1) bank[i] = Math.floor(rand() * 256);
  return bank;
}

/** Non-trivial kg_h state: every bank full-width random, scalars distinct,
 *  clearCnt 2 and playTime inside the rank clamp (so decode(encode(x)) is
 *  the identity — clamp semantics are probed separately). */
function buildPopulatedProfile(rand) {
  const profile = defaultProfileSave();
  profile.clearCnt = 2;
  profile.saveCnt = 17;
  profile.invenCnt = 29;
  profile.timeLCnt = 3;
  profile.compPercent = 42;
  profile.rankFlag = 1;
  profile.rankFrameTimeMs = 123456789;
  profile.playTimeMs = 9876543;
  profile.rankTimeMs = 555111;
  profile.padC9 = 0xab;
  for (const field of PROFILE_SAVE_FIELDS) {
    if (field.kind === 'bytes') profile[field.name] = randomBank(rand, field.width);
  }
  return profile;
}

/** Non-trivial dg_u state covering every field kind incl. the s16 tick. */
function buildPopulatedRun(rand) {
  const run = {};
  for (const field of RUN_SAVE_FIELDS) {
    if (field.kind === 'bytes') run[field.name] = randomBank(rand, field.width);
    else if (field.kind === 'i64le') run[field.name] = 60000 + field.offset;
    else if (field.kind === 's16le') run[field.name] = 42;
    else if (field.kind === 's8') run[field.name] = -1;
    else run[field.name] = 3;
  }
  return run;
}

/** Field-by-field decoded-vs-expected comparison (plain loops). */
function compareDecodedFields(expected, decoded, fields) {
  const bad = [];
  for (const field of fields) {
    const a = expected[field.name];
    const b = decoded[field.name];
    if (Array.isArray(a)) {
      if (!Array.isArray(b) || b.length !== a.length || !arrEqual(a, b)) bad.push(field.name);
    } else if (a !== b) {
      bad.push(field.name);
    }
  }
  return bad;
}

/** encode -> decode identity + second-round byte idempotence for one codec. */
function checkCodecRoundTrip(ctx, label, state, fields, encode, decode) {
  const bytes1 = encode(state);
  const decoded = decode(bytes1);
  const bad = compareDecodedFields(state, decoded, fields);
  if (bad.length > 0) {
    addFinding(ctx.findings, 3, 'save-roundtrip', 'defect',
      `Pack 3 ${label} decoded state drifts`, `fields: ${bad.join(', ')}`, { fields: bad });
  }
  const bytes2 = encode(decoded);
  if (!bytesEqual(bytes1, bytes2)) {
    addFinding(ctx.findings, 3, 'save-idempotence', 'defect',
      `Pack 3 ${label} second encode is not byte-identical`, `record ${bytes1.length} B`, null);
  }
  ctx.metrics.saveRoundTrips += 1;
  return { bytes1, decoded };
}

function checkPack3ClampSemantics(ctx) {
  const over = decodeProfileSave(encodeProfileSave({
    clearCnt: 2, playTimeMs: ROP3_PLAYTIME_CLAMP_MS + 5000000, rankTimeMs: 7,
  }));
  if (over.playTimeMs !== ROP3_PLAYTIME_CLAMP_MS) {
    addFinding(ctx.findings, 3, 'save-roundtrip', 'defect',
      'Pack 3 playTime clamp not applied on encode',
      `decoded playTimeMs=${over.playTimeMs}, want ${ROP3_PLAYTIME_CLAMP_MS}`, null);
  }
  const first = decodeProfileSave(encodeProfileSave({
    clearCnt: 1, playTimeMs: 4321, rankTimeMs: 999,
  }));
  if (first.rankTimeMs !== 4321) {
    addFinding(ctx.findings, 3, 'save-roundtrip', 'defect',
      'Pack 3 clearCnt==1 rankTime fold not applied',
      `decoded rankTimeMs=${first.rankTimeMs}, want 4321`, null);
  }
  ctx.metrics.clampProbes += 2;
}

function checkPack3ApplySemantics(ctx) {
  const saved = encodeItemSave({ itemSlots: [166, 5, 167, 9, 168] });
  const fullState = { itemSlots: [] };
  applyItemLoad(fullState, saved, { full: true });
  if (!arrEqual(fullState.itemSlots, [166, 5, 167, 9, 168])) {
    addFinding(ctx.findings, 3, 'save-roundtrip', 'defect',
      'Pack 3 applyItemLoad(full) did not restore the bag wholesale',
      `got ${JSON.stringify(fullState.itemSlots)}`, null);
  }
  const restartState = { itemSlots: [1] };
  applyItemLoad(restartState, saved, { full: false });
  if (!arrEqual(restartState.itemSlots, [166, 167, 168])) {
    addFinding(ctx.findings, 3, 'save-roundtrip', 'defect',
      'Pack 3 applyItemLoad(restart) did not filter to coll items 166..169',
      `got ${JSON.stringify(restartState.itemSlots)}`, null);
  }
  const rand = mulberry32(777);
  const profileState = buildPopulatedProfile(rand);
  const runState = buildPopulatedRun(rand);
  const record = {
    profile: encodeProfileSave(profileState),
    run: encodeRunSave(runState),
  };
  const game = { mapId: 9 };
  const profile = {};
  applyLoad(game, profile, record, { full: true });
  if (profile.saveCnt !== profileState.saveCnt || game.mapId !== runState.mapId) {
    addFinding(ctx.findings, 3, 'save-roundtrip', 'defect',
      'Pack 3 applyLoad(full) did not restore both records',
      `saveCnt=${profile.saveCnt}, mapId=${game.mapId}`, null);
  }
  const game2 = { mapId: 9 };
  const profile2 = {};
  applyLoad(game2, profile2, record, { full: false });
  if (profile2.clearCnt !== profileState.clearCnt || game2.mapId !== 9) {
    addFinding(ctx.findings, 3, 'save-roundtrip', 'defect',
      'Pack 3 applyLoad(restart) leaked run fields or lost meta',
      `clearCnt=${profile2.clearCnt}, mapId=${game2.mapId}`, null);
  }
  ctx.metrics.applyProbes += 4;
}

function checkPack3ItemRoundTrip(ctx) {
  const state = { itemSlots: [0, 5, 42, 166, 167, 168, 169, 173] };
  const bytes1 = encodeItemSave(state);
  const decoded = decodeItemSave(bytes1);
  if (!arrEqual(decoded.itemSlots, state.itemSlots)) {
    addFinding(ctx.findings, 3, 'save-roundtrip', 'defect',
      'Pack 3 item bag decoded state drifts',
      `got ${JSON.stringify(decoded.itemSlots)}`, null);
  }
  const bytes2 = encodeItemSave(decoded);
  if (!bytesEqual(bytes1, bytes2)) {
    addFinding(ctx.findings, 3, 'save-idempotence', 'defect',
      'Pack 3 item record second encode is not byte-identical',
      `record ${bytes1.length} B`, null);
  }
  ctx.metrics.saveRoundTrips += 1;
}

function checkPack3SaveTests(ctx) {
  const rand = mulberry32(4242);
  checkCodecRoundTrip(ctx, 'profile (kg_h)', buildPopulatedProfile(rand),
    PROFILE_SAVE_FIELDS, encodeProfileSave, decodeProfileSave);
  checkCodecRoundTrip(ctx, 'run (dg_u)', buildPopulatedRun(rand),
    RUN_SAVE_FIELDS, encodeRunSave, decodeRunSave);
  checkPack3ItemRoundTrip(ctx);
  checkPack3ClampSemantics(ctx);
  checkPack3ApplySemantics(ctx);
}

/** Every malformed input must fail closed (TypeError/RangeError); silent
 *  acceptance or any other error type escaping the codec is a defect. */
function checkPack3Corrupt(ctx) {
  const overflowI64 = new Uint8Array(PROFILE_SAVE_BYTES);
  overflowI64[13] = 0xff; // rankFrameTimeMs magnitude past MAX_SAFE_INTEGER
  const badItemHigh = new Uint8Array(ITEM_SAVE_BYTES).fill(0xff);
  badItemHigh[0] = 200;
  badItemHigh[1] = 0;
  const badItemNegative = new Uint8Array(ITEM_SAVE_BYTES).fill(0xff);
  badItemNegative[0] = 0xfe; // slot reads s16 -2, never natively produced
  const cases = [
    ['decodeProfileSave(null)', () => decodeProfileSave(null)],
    ['decodeProfileSave(string)', () => decodeProfileSave('x'.repeat(PROFILE_SAVE_BYTES))],
    ['decodeProfileSave(truncated 201 B)', () => decodeProfileSave(new Uint8Array(201))],
    ['decodeProfileSave(oversized 203 B)', () => decodeProfileSave(new Uint8Array(203))],
    ['decodeProfileSave(i64 overflow)', () => decodeProfileSave(overflowI64)],
    ['decodeProfileSave(non-u8 array)', () => decodeProfileSave(
      Array.from({ length: PROFILE_SAVE_BYTES }, () => 300))],
    ['decodeRunSave(truncated 100 B)', () => decodeRunSave(new Uint8Array(100))],
    ['decodeRunSave(null)', () => decodeRunSave(null)],
    ['decodeItemSave(truncated 31 B)', () => decodeItemSave(new Uint8Array(31))],
    ['decodeItemSave(slot id 200)', () => decodeItemSave(badItemHigh)],
    ['decodeItemSave(slot -2)', () => decodeItemSave(badItemNegative)],
    ['encodeItemSave(id 999)', () => encodeItemSave({ itemSlots: [999] })],
    ['encodeItemSave(17 slots)', () => encodeItemSave({ itemSlots: new Array(17).fill(0) })],
    ['encodeRunSave(missing tickTime)', () => encodeRunSave({})],
    ['encodeProfileSave(null)', () => encodeProfileSave(null)],
    ['applyItemLoad(corrupt keeps state)', () => {
      const state = { itemSlots: [7, 8] };
      applyItemLoad(state, new Uint8Array(10), { full: true });
      if (!arrEqual(state.itemSlots, [7, 8])) throw new Error('state mutated on corrupt load');
    }],
    ['applyLoad(corrupt profile)', () => applyLoad({}, {},
      { profile: new Uint8Array(3), run: new Uint8Array(RUN_SAVE_BYTES) }, { full: true })],
  ];
  for (const [label, fn] of cases) {
    ctx.metrics.corruptProbes += 1;
    const outcome = probeThrow(fn);
    if (!outcome.threw) {
      ctx.metrics.corruptUnexpected += 1;
      addFinding(ctx.findings, 3, 'corrupt-input', 'defect',
        `Pack 3 corrupt input accepted silently: ${label}`, 'expected a fail-closed throw', null);
    } else if (outcome.expected) {
      ctx.metrics.corruptExpectedThrows += 1;
    } else {
      ctx.metrics.corruptUnexpected += 1;
      addFinding(ctx.findings, 3, 'corrupt-input', 'defect',
        `Pack 3 corrupt probe threw unexpectedly: ${label}`,
        `${outcome.errorName}: ${outcome.message}`, null);
    }
  }
}

/* ------------------------------------------------------ Pack 3 fuzzing -- */

/** Load the real staged Pack 3 assets and join scenes for the VM. Image
 *  dimensions fall back to the core default (275x206) per image id: the
 *  Node harness never paints, it only needs finite camera geometry. */
function loadPack3Assets(root) {
  const mapsJson = readJson(root, 'public/assets3/maps.json');
  const contentJson = readJson(root, 'public/assets3/content.json');
  const catalogsJson = readJson(root, 'public/assets3/catalogs.json');
  const scenario = loadRoP3Scenario(mapsJson);
  const catalogs = loadRoP3Catalogs(catalogsJson);
  loadRoP3Content(contentJson);
  const vmMaps = [];
  for (const scene of scenario.byScene.values()) vmMaps.push({ ...scene, id: scene.sceneId });
  const imageDimensions = new Map();
  for (const map of vmMaps) {
    if (!imageDimensions.has(map.imageId)) imageDimensions.set(map.imageId, { w: 275, h: 206 });
  }
  const endSections = (contentJson.endings ?? []).map((row) => row.section);
  const counts = {
    scenes: scenario.sceneCount, maps: scenario.mapCount,
    catalogGroups: catalogs.groups.length, items: contentJson.items?.length ?? 0,
  };
  return { vmMaps, imageDimensions, endSections, counts };
}

function makePack3Session(assets, seed) {
  const rand = mulberry32(seed);
  const rng = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  const session = new RoP3GameSession({
    maps: assets.vmMaps, sprites: [], imageDimensions: assets.imageDimensions,
    gamePack: ROP3_PACK, clearCount: 0, endSections: assets.endSections, rng,
  });
  return { session, rand };
}

const PACK3_GAME_BANK_FIELDS = Object.freeze([
  'eventBytes', 'underBytes', 'charBytes', 'questBytes', 'keywordBytes', 'minimapBytes',
  'swCharBytes', 'swKeywordBytes', 'swSelectBytes', 'swSituBytes', 'swEventBytes',
  'swMissionBytes', 'swProfileBytes', 'passCharBytes', 'analogKey0', 'charHp',
  'doorBytes', 'doorExistBytes', 'topObjBytes', 'topObjMotBytes', 'parObjBytes',
  'zoneObjBytes', 'eachMapSituBytes', 'timelineCharBytes', 'listUpCharBytes',
  'showCharBytes', 'miniMapBytes',
]);

function checkPointFinite(point, label, violations) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    violations.push({ key: `${label}-nonfinite`, detail: `${label} = ${JSON.stringify(point)}` });
  }
}

function checkBankArray(arr, label, violations) {
  if (!Array.isArray(arr)) return;
  const bad = firstBadU8(arr);
  if (bad >= 0) violations.push({ key: `bank:${label}`, detail: `${label}[${bad}] = ${String(arr[bad])}` });
}

function collectViolations3(session, snap) {
  const violations = [];
  checkPointFinite(snap.camera, 'camera', violations);
  checkPointFinite(snap.cursor, 'cursor', violations);
  const switches = snap.switches ?? {};
  for (const key of Object.keys(switches)) checkBankArray(switches[key], `switches.${key}`, violations);
  const game = session.game ?? {};
  for (const field of PACK3_GAME_BANK_FIELDS) checkBankArray(game[field], field, violations);
  const slots = game.itemSlots;
  if (!Array.isArray(slots) || slots.length > 16) {
    violations.push({ key: 'bag-shape', detail: `itemSlots length ${Array.isArray(slots) ? slots.length : typeof slots}` });
  } else {
    for (let i = 0; i < slots.length; i += 1) {
      const v = slots[i];
      if (!Number.isInteger(v) || v < -128 || v > 173) {
        violations.push({ key: 'bag-value', detail: `itemSlots[${i}] = ${String(v)}` });
        break;
      }
    }
  }
  if (!Array.isArray(snap.queue)) {
    violations.push({ key: 'queue-shape', detail: 'snapshot queue missing' });
  } else {
    for (const entry of snap.queue) {
      if (!Number.isInteger(entry?.id) || !Number.isInteger(entry?.pc) || entry.pc < 0) {
        violations.push({ key: 'queue-entry', detail: JSON.stringify(entry) });
        break;
      }
    }
  }
  const error = session.error ?? snap.error ?? null;
  if (error) violations.push({ key: 'vm-error', detail: String(error.message ?? error) });
  return violations;
}

function pushViolations(ctx, pack, violations, extra, seen) {
  for (const violation of violations) {
    ctx.metrics.invariantViolations += 1;
    if (violation.key === 'vm-error') ctx.metrics.vmErrors += 1;
    if (seen.has(violation.key)) continue;
    seen.add(violation.key);
    addFinding(ctx.findings, pack, 'fuzz-invariant', 'defect',
      `Pack ${pack} fuzz invariant violated: ${violation.key}`,
      violation.detail, { ...extra, key: violation.key });
  }
}

function isIdle3(session) {
  return session.wait === null && Array.isArray(session.funcQueue) && session.funcQueue.length === 0;
}

function resolveWait3(session, snap, choice) {
  if (snap.wait === 'select') session.respondSelect(choice);
  else if (snap.wait === 'dialogue') session.advanceDialogue();
  else if (snap.wait === 'popup') session.dismissPopup();
  else if (snap.wait === 'gameover' && typeof session.resolveGameOver === 'function') {
    session.resolveGameOver();
  }
}

function drainPack3(session, maxTicks) {
  for (let i = 0; i < maxTicks; i += 1) {
    resolveWait3(session, session.snapshot(), 0);
    session.tick(50);
    if (isIdle3(session)) return true;
  }
  return isIdle3(session);
}

function snapshotHash3(snap) {
  return fnv1aHex(JSON.stringify({
    m: snap.mapId, p: snap.pc, w: snap.wait, c: snap.camera,
    cu: [snap.cursor?.x, snap.cursor?.y, snap.cursor?.type],
    q: snap.queue, inv: snap.inventory, sw: snap.switches, cc: snap.clearCount,
  }));
}

function midpointPack3(session, ctx, extra) {
  try {
    if (!drainPack3(session, 90)) {
      ctx.metrics.midpointSkipped += 1;
      return;
    }
    const before = session.exportRoP3Checkpoint();
    const records1 = encodeRoP3CheckpointLanes(before);
    const records2 = encodeRoP3CheckpointLanes(decodeRoP3CheckpointLanes(records1));
    let identical = true;
    for (const key of ['kg', 'dg', 'it']) {
      if (!bytesEqual(records1[key], records2[key])) identical = false;
    }
    if (!identical) {
      addFinding(ctx.findings, 3, 'save-idempotence', 'defect',
        'Pack 3 midpoint checkpoint lanes are not byte-idempotent',
        'second encode diverged', extra);
    }
    session.importRoP3Checkpoint(JSON.parse(JSON.stringify(before)));
    const drift = diffRoP3Checkpoint(before, session.exportRoP3Checkpoint());
    if (drift.length > 0) {
      addFinding(ctx.findings, 3, 'save-roundtrip', 'defect',
        'Pack 3 midpoint checkpoint round-trip drifts', drift.join(', '),
        { ...extra, drift });
    }
    ctx.metrics.midpointRoundTrips += 1;
  } catch (error) {
    addFinding(ctx.findings, 3, 'save-roundtrip', 'defect',
      'Pack 3 midpoint save/load failed', errorDetail(error), extra);
  }
}

/** Live door/zone event ids of the current map (always valid inspect
 *  targets by construction — the map's own script events). */
function liveEventIds3(session) {
  const game = session.game ?? {};
  const ids = [];
  for (const list of [game.doors, game.zones]) {
    if (!Array.isArray(list)) continue;
    for (const obj of list) {
      if (Number.isInteger(obj?.eventId) && !ids.includes(obj.eventId)) ids.push(obj.eventId);
    }
  }
  return ids;
}

/** One valid Pack 3 action: interactive waits resolve first, otherwise a
 *  seeded choice among tick / directional key / edge move (edge moves and
 *  live door/zone inspects alternate so the run traverses scenes). */
function actionStep3(session, rand, clock, metrics) {
  const snap = session.snapshot();
  if (snap.wait === 'select') {
    const options = snap.select?.options?.length ?? 1;
    session.respondSelect(randInt(rand, Math.max(1, options)));
    metrics.actions.choice += 1;
    return;
  }
  if (snap.wait === 'dialogue' || snap.wait === 'popup' || snap.wait === 'gameover') {
    resolveWait3(session, snap, 0);
    metrics.actions.advance += 1;
    return;
  }
  if (!isIdle3(session)) {
    // Tick-progressable waits (screenFx/title/camera/...): dispatching a new
    // event is invalid while busy, so the only valid action is a frame step.
    session.tick(50);
    metrics.actions.tick += 1;
    return;
  }
  const roll = rand();
  if (roll < 0.45) {
    session.tick(50);
    metrics.actions.tick += 1;
  } else if (roll < 0.65) {
    const dirKey = [-1, -2, -3, -4][randInt(rand, 4)];
    clock.now += 50;
    session.world3KeyDown(dirKey, clock.now);
    session.tick(50);
    session.world3KeyUp();
    metrics.actions.key += 1;
  } else if (roll < 0.8) {
    const ids = liveEventIds3(session);
    if (ids.length > 0 && rand() < 0.6) session.inspect(ids[randInt(rand, ids.length)]);
    else session.moveEdge(randInt(rand, 4));
    session.tick(50);
    metrics.actions.move += 1;
  } else {
    session.tick(50);
    metrics.actions.tick += 1;
  }
}

function runPack3FuzzOnce(assets, seed, steps, ctx) {
  const seen = new Set();
  const { session, rand } = makePack3Session(assets, seed);
  const clock = { now: 0 };
  try {
    session.startNewGame();
    ctx.metrics.actions.start += 1;
  } catch (error) {
    ctx.metrics.runsFailed += 1;
    addFinding(ctx.findings, 3, 'vm-error', 'defect',
      'Pack 3 fuzz startNewGame threw', errorDetail(error), { seed });
    return null;
  }
  const midpoint = Math.floor(steps / 2);
  let failed = false;
  for (let step = 0; step < steps; step += 1) {
    if (step === midpoint) midpointPack3(session, ctx, { seed, step });
    try {
      actionStep3(session, rand, clock, ctx.metrics);
    } catch (error) {
      ctx.metrics.runsFailed += 1;
      addFinding(ctx.findings, 3, 'fuzz-action', 'defect',
        'Pack 3 fuzz action threw', errorDetail(error), { seed, step });
      failed = true;
      break;
    }
    const snap = session.snapshot();
    pushViolations(ctx, 3, collectViolations3(session, snap), { seed, step }, seen);
    if (session.error || snap.error) {
      ctx.metrics.runsFailed += 1;
      failed = true;
      break;
    }
  }
  if (failed) return null;
  ctx.metrics.runsCompleted += 1;
  return snapshotHash3(session.snapshot());
}

export function runPack3NodeInvariants({ root = process.cwd(), seeds = 5, steps = 60 } = {}) {
  const findings = [];
  const metrics = {
    seeds, steps, runsCompleted: 0, runsFailed: 0,
    actions: { start: 0, tick: 0, advance: 0, choice: 0, key: 0, move: 0 },
    vmErrors: 0, invariantViolations: 0,
    determinismChecked: 0, determinismMismatches: 0, hashes: [],
    midpointRoundTrips: 0, midpointSkipped: 0,
    saveRoundTrips: 0, clampProbes: 0, applyProbes: 0,
    corruptProbes: 0, corruptExpectedThrows: 0, corruptUnexpected: 0,
    assets: null,
  };
  const ctx = { findings, metrics };
  let harnessFailed = false;
  try {
    checkPack3SaveTests(ctx);
    checkPack3Corrupt(ctx);
  } catch (error) {
    addFinding(findings, 3, 'save-roundtrip', 'defect',
      'Pack 3 save-test harness threw unexpectedly', errorDetail(error), null);
  }
  let assets = null;
  try {
    assets = loadPack3Assets(root);
    metrics.assets = assets.counts;
  } catch (error) {
    harnessFailed = true;
    addFinding(findings, 3, 'asset-load', 'defect',
      'Pack 3 real assets failed to load', errorDetail(error), null);
  }
  if (assets) {
    for (let index = 0; index < seeds; index += 1) {
      const seed = 0xc0ffee + index * 7919;
      const hash1 = runPack3FuzzOnce(assets, seed, steps, ctx);
      const hash2 = runPack3FuzzOnce(assets, seed, steps, ctx);
      if (hash1 && hash2) {
        metrics.determinismChecked += 1;
        if (hash1 !== hash2) {
          metrics.determinismMismatches += 1;
          addFinding(findings, 3, 'determinism', 'defect',
            'Pack 3 seeded runs diverged', `${hash1} != ${hash2}`, { seed });
        }
        metrics.hashes.push({ seed, hash: hash1 });
      } else if (hash1 || hash2) {
        metrics.hashes.push({ seed, hash: hash1 ?? hash2 });
      }
    }
  }
  return finalize(3, findings, metrics, harnessFailed);
}

/* ------------------------------------------------------ Pack 4 storage -- */

/** Map-backed localStorage stand-in (getItem/setItem/removeItem contract). */
function makeMemoryStorage() {
  const map = new Map();
  return {
    map,
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
  };
}

/** Join the real Pack 4 banks exactly like the boot host (311 VM maps). */
function loadPack4Assets(root) {
  const scenarioJson = readJson(root, 'public/assets4/scenario.json');
  const mapsJson = readJson(root, 'public/assets4/maps.json');
  const contentJson = readJson(root, 'public/assets4/content.json');
  const textbanksJson = readJson(root, 'public/assets4/textbanks.json');
  const scenario = loadRoP4Scenario(scenarioJson);
  loadRoP4Content(contentJson);
  const textbanks = loadRoP4TextBanks(textbanksJson);
  const mapsByFile = new Map();
  for (const entry of mapsJson.maps ?? []) {
    const match = /^df(\d+)_0$/.exec(entry?.name ?? '');
    if (match) mapsByFile.set(Number(match[1]), entry.map);
  }
  const vmMaps = [];
  for (const record of scenario.byScene.values()) {
    vmMaps.push({
      id: record.id, imageId: 0, entry: record.header?.entry,
      mapFile: record.header?.mapFile, bg: record.header?.bg,
      objects: buildObjectTables4(mapsByFile.get(record.header.mapFile)),
      doors: [], functions: record.functions, conditions: record.conditions, strings: record.strings,
    });
  }
  for (const bank of scenario.bySystem.values()) {
    vmMaps.push({
      id: bank.assetId - 172, imageId: 0, entry: bank.header?.entry,
      mapFile: bank.header?.mapFile, bg: bank.header?.bg,
      objects: buildObjectTables4(mapsByFile.get(bank.header.mapFile)),
      doors: [], functions: bank.functions, conditions: bank.conditions, strings: bank.strings,
    });
  }
  vmMaps.sort((a, b) => a.id - b.id);
  const counts = {
    scenes: scenario.sceneCount, systemBanks: scenario.systemBankCount,
    vmMaps: vmMaps.length, textBanks: textbanks.counts?.banks ?? textbanks.banks?.length ?? 0,
    items: contentJson.items?.length ?? 0,
  };
  return { vmMaps, counts };
}

function makePack4Session(assets, seed) {
  const rand = mulberry32(seed);
  const session = new RoP4GameSession({
    maps: assets.vmMaps, sprites: [], imageDimensions: new Map(),
    gamePack: ROP4_PACK, clearCount: 0,
  });
  session.rng4 = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  return { session, rand };
}

const PACK4_U8_BANK_FIELDS = Object.freeze([
  'eventBytes', 'underBytes', 'charBytes', 'questBytes', 'keywordBytes', 'minimapBytes',
  'selectBytes4', 'situBytes4', 'situBBytes4', 'charBytes4', 'charMirrorBytes4',
  'keywordBytes4', 'profileBytes4', 'passCharBytes4', 'missionBytes4', 'miniMapBytes4',
  'counterBytes4', 'opaqueDGameBytes', 'opaqueCommonBytes', 'menuBytes',
]);

function checkQueue4(snap, violations) {
  if (!Array.isArray(snap.queue)) {
    violations.push({ key: 'queue-shape', detail: 'snapshot queue missing' });
    return;
  }
  for (const entry of snap.queue) {
    if (!Number.isInteger(entry?.id) || !Number.isInteger(entry?.pc) || entry.pc < 0) {
      violations.push({ key: 'queue-entry', detail: JSON.stringify(entry) });
      return;
    }
  }
}

function collectViolations4(session, snap) {
  const violations = [];
  checkPointFinite(snap.camera, 'camera', violations);
  checkPointFinite(snap.cursor, 'cursor', violations);
  const fx = session.game?.cameraFx4;
  if (fx) {
    for (const field of ['viewX', 'viewY', 'frameX', 'frameY', 'maxX', 'maxY']) {
      if (typeof fx[field] === 'number' && !Number.isFinite(fx[field])) {
        violations.push({ key: `cameraFx:${field}`, detail: `${field} = ${String(fx[field])}` });
      }
    }
  }
  const switches = snap.switches ?? {};
  for (const key of Object.keys(switches)) checkBankArray(switches[key], `switches.${key}`, violations);
  const game = session.game ?? {};
  for (const field of PACK4_U8_BANK_FIELDS) checkBankArray(game[field], field, violations);
  checkBankArray(session.profile?.endings, 'profile.endings', violations);
  if (Array.isArray(game.paramBytes4)) {
    for (let i = 0; i < game.paramBytes4.length; i += 1) {
      const v = game.paramBytes4[i];
      if (!Number.isInteger(v) || v < -128 || v > 255) {
        violations.push({ key: 'bank:paramBytes4', detail: `paramBytes4[${i}] = ${String(v)}` });
        break;
      }
    }
  }
  if (Array.isArray(game.passChar4)) {
    for (let i = 0; i < game.passChar4.length; i += 1) {
      const v = game.passChar4[i];
      if (!Number.isInteger(v) || v < -32768 || v > 32767) {
        violations.push({ key: 'bank:passChar4', detail: `passChar4[${i}] = ${String(v)}` });
        break;
      }
    }
  }
  const slots = game.itemSlots;
  if (!Array.isArray(slots) || slots.length > 16) {
    violations.push({ key: 'bag-shape', detail: `itemSlots length ${Array.isArray(slots) ? slots.length : typeof slots}` });
  } else {
    for (let i = 0; i < slots.length; i += 1) {
      const v = slots[i];
      if (!Number.isInteger(v) || v < -1 || v > 255) {
        violations.push({ key: 'bag-value', detail: `itemSlots[${i}] = ${String(v)}` });
        break;
      }
    }
  }
  checkQueue4(snap, violations);
  const timer4 = game.timer4;
  if (timer4 && (!Number.isFinite(timer4.limitMs) || !Number.isFinite(timer4.elapsedMs))) {
    violations.push({ key: 'timer4-nonfinite', detail: JSON.stringify(timer4) });
  }
  const insB = game.insTimerB4;
  if (insB && typeof insB === 'object') {
    for (const field of ['limitMs', 'accMs']) {
      if (typeof insB[field] === 'number' && !Number.isFinite(insB[field])) {
        violations.push({ key: `insTimerB:${field}`, detail: `${field} = ${String(insB[field])}` });
      }
    }
  }
  const error = session.error ?? snap.error ?? null;
  if (error) violations.push({ key: 'vm-error', detail: String(error.message ?? error) });
  return violations;
}

function isIdle4(session) {
  return session.wait === null && Array.isArray(session.funcQueue) && session.funcQueue.length === 0;
}

function resolveWait4(session, snap) {
  if (snap.wait === 'select') session.respondSelect(0);
  else if (snap.wait === 'dialogue') session.advanceDialogue();
  else if (snap.wait === 'popup') session.dismissPopup();
  else if (snap.wait === 'minigame' && typeof session.resolveMinigame === 'function') {
    session.resolveMinigame(true);
  } else if (snap.wait === 'qte' && typeof session.resolveQte === 'function') {
    session.resolveQte(true);
  } else if (snap.wait === 'route' && typeof session.respondRoute === 'function') {
    session.respondRoute(0);
  } else if (snap.wait === 'gameover' && typeof session.resolveGameOver === 'function') {
    session.resolveGameOver();
  }
}

/** Drain to room idle. `stepMs` 0 freezes the host clock so a reload's
 *  entry replay cannot bank play-time drift into the kgame lane. */
function drainPack4(session, clock, maxTicks, stepMs) {
  for (let i = 0; i < maxTicks; i += 1) {
    resolveWait4(session, session.snapshot());
    clock.now += stepMs;
    session.tick(clock.now);
    if (isIdle4(session)) return true;
  }
  return isIdle4(session);
}

function snapshotHash4(snap) {
  return fnv1aHex(JSON.stringify({
    m: snap.mapId, p: snap.pc, w: snap.wait, c: snap.camera,
    cu: [snap.cursor?.x, snap.cursor?.y, snap.cursor?.type],
    q: snap.queue, inv: snap.inventory, sw: snap.switches, tm: snap.timer, cc: snap.clearCount,
  }));
}

/** One slot cycle from idle: export -> save -> load -> frozen-clock drain
 *  -> export. The frozen clock keeps the kgame play-time lane out of the
 *  drift verdict (entry replay at an advancing clock legitimately banks
 *  elapsed play time). */
function slotCycle4(session, clock, storage, slot) {
  const before = session.exportRoP4Checkpoint();
  saveRoP4Slot(storage, session, { slot });
  const loaded = loadRoP4Slot(storage, session, { slot });
  if (loaded === null) return { before, after: null, drift: ['load-returned-null'], idleAfter: false };
  const idleAfter = drainPack4(session, clock, 140, 0);
  if (!idleAfter) return { before, after: null, drift: [], idleAfter: false };
  const after = session.exportRoP4Checkpoint();
  return { before, after, drift: diffRoP4Checkpoint(before, after), idleAfter: true };
}

function midpointPack4(session, clock, ctx, extra) {
  try {
    if (!drainPack4(session, clock, 140, 50)) {
      ctx.metrics.midpointSkipped += 1;
      return;
    }
    const storage = makeMemoryStorage();
    const first = slotCycle4(session, clock, storage, 1);
    if (!first.idleAfter && first.drift.length > 0 && first.after === null && first.drift[0] === 'load-returned-null') {
      addFinding(ctx.findings, 4, 'save-roundtrip', 'defect',
        'Pack 4 midpoint slot load returned null', 'valid payload rejected', extra);
      return;
    }
    if (!first.idleAfter) {
      ctx.metrics.midpointSkipped += 1;
      addFinding(ctx.findings, 4, 'save-roundtrip', 'warning',
        'Pack 4 midpoint reload did not settle to idle', 'drift check skipped', extra);
      return;
    }
    if (first.drift.length > 0) {
      addFinding(ctx.findings, 4, 'save-roundtrip', 'defect',
        'Pack 4 midpoint slot round-trip drifts', first.drift.join(', '),
        { ...extra, drift: first.drift });
    }
    ctx.metrics.midpointRoundTrips += 1;
    const second = slotCycle4(session, clock, storage, 1);
    if (second.idleAfter && second.drift.length > 0) {
      addFinding(ctx.findings, 4, 'save-idempotence', 'defect',
        'Pack 4 midpoint second slot cycle drifts', second.drift.join(', '),
        { ...extra, drift: second.drift });
    }
  } catch (error) {
    addFinding(ctx.findings, 4, 'save-roundtrip', 'defect',
      'Pack 4 midpoint save/load failed', errorDetail(error), extra);
  }
}

function patternPack4Banks(session) {
  const game = session.game;
  for (const field of ['eventBytes', 'keywordBytes4', 'charBytes4', 'situBytes4']) {
    const arr = game[field];
    if (!Array.isArray(arr)) continue;
    const n = Math.min(arr.length, 48);
    for (let i = 0; i < n; i += 1) arr[i] = (i * 13 + 7) & 0xff;
  }
  game.itemSlots = [1, 42, 166, 173];
  game.heroChar = 2;
}

function checkPack4ProfileAndCostume(ctx, storage, session) {
  const profileSrc = session.exportRoP4Profile();
  if (saveRoP4Profile(storage, session) !== true) {
    addFinding(ctx.findings, 4, 'save-roundtrip', 'defect',
      'Pack 4 profile save was refused', 'saveRoP4Profile returned false', null);
  }
  const loaded = loadRoP4Profile(storage);
  const endingsOk = arrEqual(loaded.endings, profileSrc.endings);
  const optionsOk = arrEqual(loaded.options, profileSrc.options);
  const commonOk = !Array.isArray(profileSrc.common) || arrEqual(loaded.common, profileSrc.common);
  if (!endingsOk || !optionsOk || !commonOk) {
    addFinding(ctx.findings, 4, 'save-roundtrip', 'defect',
      'Pack 4 profile round-trip drifts',
      `endings=${endingsOk} options=${optionsOk} common=${commonOk}`, null);
  }
  saveRoP4Profile(storage, {
    options: loaded.options, endings: loaded.endings, common: loaded.common,
  });
  const reloaded = loadRoP4Profile(storage);
  if (!arrEqual(reloaded.endings, loaded.endings) || !arrEqual(reloaded.options, loaded.options)) {
    addFinding(ctx.findings, 4, 'save-idempotence', 'defect',
      'Pack 4 profile second save is not idempotent', 'endings/options diverged', null);
  }
  ctx.metrics.profileRoundTrips += 1;
  const costume = Array.from({ length: 36 }, (_, i) => (i * 17 + 3) & 0xff);
  if (saveRoP4Costume(storage, costume) !== true) {
    addFinding(ctx.findings, 4, 'save-roundtrip', 'defect',
      'Pack 4 costume save was refused', 'saveRoP4Costume returned false', null);
  }
  if (!arrEqual(loadRoP4Costume(storage), costume)) {
    addFinding(ctx.findings, 4, 'save-roundtrip', 'defect',
      'Pack 4 costume round-trip drifts', 'equip bytes diverged', null);
  }
  saveRoP4Costume(storage, loadRoP4Costume(storage));
  if (!arrEqual(loadRoP4Costume(storage), costume)) {
    addFinding(ctx.findings, 4, 'save-idempotence', 'defect',
      'Pack 4 costume second save is not idempotent', 'equip bytes diverged', null);
  }
  ctx.metrics.costumeRoundTrips += 1;
}

/** Dedicated Pack 4 transport test: non-trivial populated session, slot
 *  round-trip into a FRESH session (zero drift), re-save idempotence,
 *  profile + costume. Returns the source session for corrupt probes. */
function checkPack4SaveTests(ctx, assets) {
  const { session } = makePack4Session(assets, 20240);
  session.startNewGame();
  const clock = { now: 0 };
  if (!drainPack4(session, clock, 220, 50)) {
    addFinding(ctx.findings, 4, 'save-roundtrip', 'defect',
      'Pack 4 could not reach room idle for the save baseline',
      `wait=${session.wait}`, null);
    return session;
  }
  patternPack4Banks(session);
  const storage = makeMemoryStorage();
  const before = session.exportRoP4Checkpoint();
  saveRoP4Slot(storage, session, { slot: 2 });
  const { session: fresh } = makePack4Session(assets, 555);
  const loaded = loadRoP4Slot(storage, fresh, { slot: 2 });
  if (loaded === null) {
    addFinding(ctx.findings, 4, 'save-roundtrip', 'defect',
      'Pack 4 slot load into a fresh session returned null', 'valid payload rejected', null);
    return session;
  }
  const freshClock = { now: 0 };
  if (!drainPack4(fresh, freshClock, 180, 0)) {
    addFinding(ctx.findings, 4, 'save-roundtrip', 'warning',
      'Pack 4 reloaded session did not settle to idle', `wait=${fresh.wait}`, null);
  } else {
    const drift = diffRoP4Checkpoint(before, fresh.exportRoP4Checkpoint());
    if (drift.length > 0) {
      addFinding(ctx.findings, 4, 'save-roundtrip', 'defect',
        'Pack 4 slot round-trip drifts (fresh session)', drift.join(', '), { drift });
    }
    ctx.metrics.saveRoundTrips += 1;
    saveRoP4Slot(storage, fresh, { slot: 2 });
    const { session: fresh2 } = makePack4Session(assets, 556);
    loadRoP4Slot(storage, fresh2, { slot: 2 });
    if (drainPack4(fresh2, freshClock, 180, 0)) {
      const drift2 = diffRoP4Checkpoint(before, fresh2.exportRoP4Checkpoint());
      if (drift2.length > 0) {
        addFinding(ctx.findings, 4, 'save-idempotence', 'defect',
          'Pack 4 slot second round-trip drifts', drift2.join(', '), { drift: drift2 });
      }
      ctx.metrics.saveRoundTrips += 1;
    }
  }
  checkPack4ProfileAndCostume(ctx, storage, session);
  return session;
}

/** Corrupt slot payloads must be rejected (null) without throwing and
 *  without touching the live session; any escape is a defect. */
function checkPack4CorruptSlots(ctx, storage, session, goodPayload) {
  const slotKey = rop4SlotKey(2);
  let goodCheckpoint = null;
  try { goodCheckpoint = JSON.parse(goodPayload)?.checkpoint ?? null; } catch { goodCheckpoint = null; }
  const envelope = (checkpoint) => JSON.stringify({ format: ROP4_RUN_FORMAT, savedAtMs: 1, checkpoint });
  const cases = [
    ['slot invalid JSON', '{oops'],
    ['slot truncated JSON', goodPayload ? goodPayload.slice(0, Math.floor(goodPayload.length / 3)) : '{"format":'],
    ['slot foreign format', JSON.stringify({ format: 'foreign-v9', checkpoint: goodCheckpoint })],
    ['slot json null', 'null'],
    ['slot json array', '[]'],
    ['slot json number', '12345'],
  ];
  if (goodCheckpoint) {
    cases.push(['slot bad endings length', envelope({ ...goodCheckpoint, endings: [1, 2] })]);
    cases.push(['slot excluded lane', envelope({ ...goodCheckpoint, selectBytes4: [0, 0, 0] })]);
    cases.push(['slot null checkpoint', envelope(null)]);
  }
  for (const [label, payload] of cases) {
    ctx.metrics.corruptProbes += 1;
    storage.setItem(slotKey, payload);
    const beforeSnap = session.snapshot();
    let result = 'threw';
    let thrown = null;
    try { result = loadRoP4Slot(storage, session, { slot: 2 }); } catch (error) { thrown = error; }
    if (thrown) {
      ctx.metrics.corruptUnexpected += 1;
      addFinding(ctx.findings, 4, 'corrupt-input', 'defect',
        `Pack 4 corrupt load crashed: ${label}`, errorDetail(thrown), null);
      continue;
    }
    const afterSnap = session.snapshot();
    const touched = afterSnap.mapId !== beforeSnap.mapId || afterSnap.wait !== beforeSnap.wait
      || afterSnap.pc !== beforeSnap.pc;
    if (result !== null) {
      ctx.metrics.corruptUnexpected += 1;
      addFinding(ctx.findings, 4, 'corrupt-input', 'defect',
        `Pack 4 corrupt payload accepted: ${label}`, 'loadRoP4Slot returned a checkpoint', null);
    } else if (touched) {
      ctx.metrics.corruptUnexpected += 1;
      addFinding(ctx.findings, 4, 'corrupt-input', 'defect',
        `Pack 4 corrupt load touched the live session: ${label}`,
        `map ${beforeSnap.mapId}->${afterSnap.mapId}, wait ${beforeSnap.wait}->${afterSnap.wait}`, null);
    } else {
      ctx.metrics.corruptRejected += 1;
    }
  }
  // Raw byte payloads (non-string storage values) must not crash readers.
  ctx.metrics.corruptProbes += 1;
  storage.map.set(slotKey, new Uint8Array([123, 34, 125]));
  let byteResult = 'ok';
  try { loadRoP4Slot(storage, session, { slot: 2 }); } catch { byteResult = 'threw'; }
  if (byteResult === 'threw') {
    ctx.metrics.corruptUnexpected += 1;
    addFinding(ctx.findings, 4, 'corrupt-input', 'defect',
      'Pack 4 byte payload crashed the slot reader', 'Uint8Array payload', null);
  } else {
    ctx.metrics.corruptRejected += 1;
  }
  if (goodPayload) storage.setItem(slotKey, goodPayload);
}

function checkPack4CorruptSatellites(ctx, storage, session) {
  const profileKey = rop4ProfileKey();
  const costumeKey = rop4CostumeKey();
  const profileCases = [
    ['profile invalid JSON', () => storage.setItem(profileKey, '{bad')],
    ['profile foreign format', () => storage.setItem(profileKey,
      JSON.stringify({ format: 'foreign-v9', options: [], endings: [] }))],
  ];
  for (const [label, seed] of profileCases) {
    ctx.metrics.corruptProbes += 1;
    seed();
    let loaded = null;
    let thrown = null;
    try { loaded = loadRoP4Profile(storage); } catch (error) { thrown = error; }
    if (thrown || loaded?.via !== 'default') {
      ctx.metrics.corruptUnexpected += 1;
      addFinding(ctx.findings, 4, 'corrupt-input', 'defect',
        `Pack 4 corrupt profile mishandled: ${label}`,
        thrown ? errorDetail(thrown) : `via=${loaded?.via}`, null);
    } else {
      ctx.metrics.corruptRejected += 1;
    }
  }
  const costumeCases = [
    ['costume invalid JSON', () => storage.setItem(costumeKey, '{bad')],
    ['costume short record', () => storage.setItem(costumeKey,
      JSON.stringify({ format: ROP4_COSTUME_FORMAT, savedAtMs: 1, record: [1, 2, 3] }))],
    ['costume foreign format', () => storage.setItem(costumeKey,
      JSON.stringify({ format: 'foreign-v9', record: new Array(36).fill(0) }))],
  ];
  for (const [label, seed] of costumeCases) {
    ctx.metrics.corruptProbes += 1;
    seed();
    let loaded = 'threw';
    try { loaded = loadRoP4Costume(storage); } catch { loaded = 'threw'; }
    if (loaded !== null) {
      ctx.metrics.corruptUnexpected += 1;
      addFinding(ctx.findings, 4, 'corrupt-input', 'defect',
        `Pack 4 corrupt costume mishandled: ${label}`, `loaded=${String(loaded)}`, null);
    } else {
      ctx.metrics.corruptRejected += 1;
    }
  }
  // Save-side validation throws are expected fail-closed behaviour.
  const saveCases = [
    ['saveRoP4Costume(short)', () => saveRoP4Costume(storage, [1, 2, 3])],
    ['saveRoP4Costume(non-u8)', () => saveRoP4Costume(storage, new Array(36).fill(300))],
    ['saveRoP4Slot(null session)', () => saveRoP4Slot(storage, null, { slot: 0 })],
    ['loadRoP4Slot(null session, valid payload)', () => {
      if (loadRoP4Slot(storage, null, { slot: 2 }) !== null) throw new Error('accepted');
    }],
  ];
  for (const [label, fn] of saveCases) {
    ctx.metrics.corruptProbes += 1;
    const outcome = probeThrow(fn);
    const expectedOk = label.startsWith('loadRoP4Slot')
      ? !outcome.threw
      : outcome.threw && outcome.expected;
    if (expectedOk) {
      ctx.metrics.corruptExpectedThrows += 1;
    } else {
      ctx.metrics.corruptUnexpected += 1;
      addFinding(ctx.findings, 4, 'corrupt-input', 'defect',
        `Pack 4 save-side probe mishandled: ${label}`,
        outcome.threw ? `${outcome.errorName}: ${outcome.message}` : 'no throw, expected validation', null);
    }
  }
  void session;
}

function checkPack4Corrupt(ctx, assets, sourceSession) {
  const storage = makeMemoryStorage();
  let goodPayload = null;
  try {
    saveRoP4Slot(storage, sourceSession, { slot: 2 });
    goodPayload = storage.getItem(rop4SlotKey(2));
  } catch {
    goodPayload = null; // expected: source never reached idle; generic cases still run
  }
  checkPack4CorruptSlots(ctx, storage, sourceSession, goodPayload);
  checkPack4CorruptSatellites(ctx, storage, sourceSession);
  void assets;
}

/* ------------------------------------------------------ Pack 4 fuzzing -- */

/** One valid Pack 4 action. Interactive waits resolve first (a pointer tap
 *  on a textbox/select is the same seam); in the idle room the pointer has
 *  no VM-level verb (the host tap resolver owns it), so a pointer action is
 *  a frame step, while key drives an edge move through the core seam. */
function actionStep4(session, rand, clock, metrics) {
  const snap = session.snapshot();
  if (snap.wait === 'select') {
    const options = snap.select?.options?.length ?? 1;
    session.respondSelect(randInt(rand, Math.max(1, options)));
    metrics.actions.choice += 1;
    return;
  }
  if (snap.wait === 'dialogue' || snap.wait === 'popup') {
    resolveWait4(session, snap);
    metrics.actions.advance += 1;
    return;
  }
  if (snap.wait === 'minigame' && typeof session.resolveMinigame === 'function') {
    session.resolveMinigame(rand() < 0.5);
    metrics.actions.advance += 1;
    return;
  }
  if (snap.wait === 'qte' && typeof session.resolveQte === 'function') {
    session.resolveQte(rand() < 0.5);
    metrics.actions.advance += 1;
    return;
  }
  if (snap.wait === 'route' && typeof session.respondRoute === 'function') {
    session.respondRoute(0);
    metrics.actions.choice += 1;
    return;
  }
  if (!isIdle4(session)) {
    // Tick-progressable waits (camera/cursor/...): dispatch is invalid
    // while busy, so the only valid action is a frame step.
    clock.now += 50;
    session.tick(clock.now);
    metrics.actions.tick += 1;
    return;
  }
  const roll = rand();
  if (roll < 0.4) {
    clock.now += 50;
    session.tick(clock.now);
    metrics.actions.tick += 1;
  } else if (roll < 0.6) {
    session.moveEdge(randInt(rand, 4));
    clock.now += 50;
    session.tick(clock.now);
    metrics.actions.key += 1;
  } else if (roll < 0.8) {
    clock.now += 50;
    session.tick(clock.now);
    metrics.actions.pointer += 1;
  } else {
    clock.now += 50;
    session.tick(clock.now);
    metrics.actions.tick += 1;
  }
}

function runPack4FuzzOnce(assets, seed, steps, ctx) {
  const seen = new Set();
  const { session, rand } = makePack4Session(assets, seed);
  const clock = { now: 0 };
  try {
    session.startNewGame();
    ctx.metrics.actions.start += 1;
  } catch (error) {
    ctx.metrics.runsFailed += 1;
    addFinding(ctx.findings, 4, 'vm-error', 'defect',
      'Pack 4 fuzz startNewGame threw', errorDetail(error), { seed });
    return null;
  }
  const midpoint = Math.floor(steps / 2);
  let failed = false;
  for (let step = 0; step < steps; step += 1) {
    if (step === midpoint) midpointPack4(session, clock, ctx, { seed, step });
    try {
      actionStep4(session, rand, clock, ctx.metrics);
    } catch (error) {
      ctx.metrics.runsFailed += 1;
      addFinding(ctx.findings, 4, 'fuzz-action', 'defect',
        'Pack 4 fuzz action threw', errorDetail(error), { seed, step });
      failed = true;
      break;
    }
    const snap = session.snapshot();
    pushViolations(ctx, 4, collectViolations4(session, snap), { seed, step }, seen);
    if (session.error || snap.error) {
      ctx.metrics.runsFailed += 1;
      failed = true;
      break;
    }
  }
  if (failed) return null;
  ctx.metrics.runsCompleted += 1;
  return snapshotHash4(session.snapshot());
}

export function runPack4NodeInvariants({ root = process.cwd(), seeds = 5, steps = 60 } = {}) {
  const findings = [];
  const metrics = {
    seeds, steps, runsCompleted: 0, runsFailed: 0,
    actions: { start: 0, tick: 0, advance: 0, choice: 0, key: 0, pointer: 0 },
    vmErrors: 0, invariantViolations: 0,
    determinismChecked: 0, determinismMismatches: 0, hashes: [],
    midpointRoundTrips: 0, midpointSkipped: 0,
    saveRoundTrips: 0, profileRoundTrips: 0, costumeRoundTrips: 0,
    corruptProbes: 0, corruptRejected: 0, corruptExpectedThrows: 0, corruptUnexpected: 0,
    assets: null,
  };
  const ctx = { findings, metrics };
  let harnessFailed = false;
  let assets = null;
  try {
    assets = loadPack4Assets(root);
    metrics.assets = assets.counts;
  } catch (error) {
    harnessFailed = true;
    addFinding(findings, 4, 'asset-load', 'defect',
      'Pack 4 real assets failed to load', errorDetail(error), null);
  }
  if (assets) {
    let sourceSession = null;
    try {
      sourceSession = checkPack4SaveTests(ctx, assets);
    } catch (error) {
      addFinding(findings, 4, 'save-roundtrip', 'defect',
        'Pack 4 save-test harness threw unexpectedly', errorDetail(error), null);
    }
    if (sourceSession) {
      try {
        checkPack4Corrupt(ctx, assets, sourceSession);
      } catch (error) {
        addFinding(findings, 4, 'corrupt-input', 'defect',
          'Pack 4 corrupt-test harness threw unexpectedly', errorDetail(error), null);
      }
    }
    for (let index = 0; index < seeds; index += 1) {
      const seed = 0xd00d + index * 104729;
      const hash1 = runPack4FuzzOnce(assets, seed, steps, ctx);
      const hash2 = runPack4FuzzOnce(assets, seed, steps, ctx);
      if (hash1 && hash2) {
        metrics.determinismChecked += 1;
        if (hash1 !== hash2) {
          metrics.determinismMismatches += 1;
          addFinding(findings, 4, 'determinism', 'defect',
            'Pack 4 seeded runs diverged', `${hash1} != ${hash2}`, { seed });
        }
        metrics.hashes.push({ seed, hash: hash1 });
      } else if (hash1 || hash2) {
        metrics.hashes.push({ seed, hash: hash1 ?? hash2 });
      }
    }
  }
  return finalize(4, findings, metrics, harnessFailed);
}
