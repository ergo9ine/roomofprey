/** Pack-3 save lanes BUILT: the 24 native fields ride the VM checkpoint (D1-D9).
 *
 * The defects `tests/rop3-save-seam-faithful.test.js` pinned green were: the
 * port zeroed analogKey0 (D1), doorBytes/doorExistBytes (D2),
 * timelineBytes/timelineCharBytes (D3), the five obj/zone banks (D4),
 * eachMapSituBytes (D5), the six kg_h meta counters (D6), the three
 * character/minimap banks (D7), playTimeMs/rankTimeMs (D8) — plus the two
 * unnumbered dg_u cursor bytes timeCharCurIdx/timeTimeCurIdx (hardcoded 0 in
 * the projection) — and vm-rop3.js had no checkpoint pair at all (D9), so a
 * reload re-locked doors and reset clues, objects, the timeline, play time
 * and the save count.
 *
 * This suite proves the build: a run with doors opened, an analog key set,
 * objects moved, two timeline entries, a nonzero play time and save count
 * exports the NATIVE bytes at the NATIVE offsets (compared against the
 * fixture's words, never hardcoded here), imports back to an identical
 * checkpoint (diff = none), installs banks BEFORE enterMap, and keeps the
 * seam-key symmetry between ROP3_SAVED_LANES and the checkpoint wire keys.
 * No image is opened anywhere (hard rule). No browser run.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PROFILE_SAVE_FIELDS,
  RUN_SAVE_FIELDS,
  PROFILE_SAVE_BYTES,
  RUN_SAVE_BYTES,
  ITEM_SAVE_BYTES,
  ROP3_SAVED_LANES,
  ROP3_SAVED_LANE_BY_NAME,
  ROP3_SAVED_LANE_COUNT,
  ROP3_CHECKPOINT_KIND,
  ROP3_CHECKPOINT_VERSION,
  encodeRoP3CheckpointLanes,
  decodeRoP3CheckpointLanes,
  encodeRunSave,
  encodeProfileSave,
  decodeProfileSave,
} from '../src/game/rop3/saves3.js';
import {
  exportRoP3Checkpoint,
  importRoP3Checkpoint,
  diffRoP3Checkpoint,
  driftLineForRoP3,
  ROP3_CHECKPOINT_EXCLUDED,
} from '../src/game/rop3/checkpoint3.js';
import {
  setRoP3SaveBankByte,
  ROP3_SAVE_BANK_WIDTHS,
} from '../src/game/rop3/state3.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import {
  projectProfileSave,
  applyProfileSave,
} from '../src/ui/rop3/saves.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { loadWorld, newSession } from './fixtures/rop3-routes/lib.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORDS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-save-seam-faithful', 'native-words.json'), 'utf8'));
const PROFILE_WORDS = Object.fromEntries(WORDS.profileFields.map((f) => [f.name, f]));
const RUN_WORDS = Object.fromEntries(WORDS.runFields.map((f) => [f.name, f]));

/** Empty-bank scene: entryCount 0 takes _enterEmptyScene (no entry dispatch). */
function synthMap(id) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 0, chunks: [] },
    conditions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };
}

function freshRoP3(mapId = 5) {
  const session = new RoP3GameSession({
    maps: [synthMap(mapId)],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
  });
  session.enterMap(mapId);
  return session;
}

/** Plant one distinctive value per new lane (the "played run"). */
function plantRun(session) {
  const g = session.game;
  setRoP3SaveBankByte(g, 'analogKey0', 0, 1);
  setRoP3SaveBankByte(g, 'analogKey0', 1, 2);
  setRoP3SaveBankByte(g, 'analogKey0', 2, 3);
  setRoP3SaveBankByte(g, 'analogKey0', 3, 4);
  setRoP3SaveBankByte(g, 'doorBytes', 7, 1); // door 7 opened
  setRoP3SaveBankByte(g, 'doorExistBytes', 7, 1);
  setRoP3SaveBankByte(g, 'doorBytes', 0, 3);
  setRoP3SaveBankByte(g, 'timelineBytes', 0, 5); // two timeline entries
  setRoP3SaveBankByte(g, 'timelineBytes', 40, 9);
  setRoP3SaveBankByte(g, 'timelineCharBytes', 0, 1);
  setRoP3SaveBankByte(g, 'timelineCharBytes', 2, 2);
  g.timeCharCurIdx = 2;
  g.timeTimeCurIdx = 9;
  setRoP3SaveBankByte(g, 'eachMapSituBytes', 2, 4);
  setRoP3SaveBankByte(g, 'norObjBytes', 100, 7); // objects moved
  setRoP3SaveBankByte(g, 'topObjBytes', 3, 2);
  setRoP3SaveBankByte(g, 'topObjMotBytes', 10, 6);
  setRoP3SaveBankByte(g, 'parObjBytes', 0, 1);
  setRoP3SaveBankByte(g, 'zoneObjBytes', 151, 8);
  g.saveCnt = 9;
  g.invenCnt = 12;
  g.timeLCnt = 3;
  // D2: compPercent is RECOMPUTED from the live collection banks at save time
  // (CollMain_checkCompPercent @0x8dd94: floor(100*sum/360)); it is never the
  // carried cell. Plant banks yielding the same distinctive 44:
  // profile(100 slots) + keyword(60 slots) + ending bit 3 = 161 -> 44.
  g.swProfileBytes = new Array(26).fill(0xff); // 100 profile slots nonzero
  g.swKeywordBytes = new Array(53).fill(0);
  for (let i = 0; i < 15; i += 1) g.swKeywordBytes[i] = 0xff; // 60 keyword slots
  g.compPercent = 0; // stale carried cell; the save path never reads it
  g.rankFlag = 1;
  g.rankFrameTimeMs = 123456789;
  setRoP3SaveBankByte(g, 'listUpCharBytes', 0, 1);
  setRoP3SaveBankByte(g, 'listUpCharBytes', 3, 4);
  setRoP3SaveBankByte(g, 'showCharBytes', 1, 6);
  setRoP3SaveBankByte(g, 'miniMapBytes', 5, 1);
  g.playTimeMs = 54321;
  g.rankTimeMs = 999999999;
  g.miniMapIdx = 2; // the raw _iMiniMapIdx byte (synthMap has no SCR header: nothing re-stamps it)
  g.itemSlots = [1, 166]; // native 166 (collection reward): the VM's u8 bag
  g.timer2.limitMs = 180000;
  g.rTimer.limitMs = 60000;
  // [rop3-parity-lifecycle] an R-timer limit only exists after RTimerOn, which
  // also sets +0x58/+0x49 (@0x4fe74/@0x4febc); loadRTimer @0x4ff2c drops the
  // limit when +0x49 is clear, so the planted state carries the flag too.
  g.rTimerOn = true;
  g.timerFlag29 = 1; // RTimerOn @0x4fe90 also stores GameFrame+0x29 = 1
  session.profile.endings = [0x08, 0, 0, 0]; // ending bit 3
  return g;
}

/* ---------------- 1. lane table: 49 lanes derived from the codec -------- */

test('ROP3_SAVED_LANES: 49 lanes (18 kg_h + 30 dg_u + it_e) mirroring the native tables', () => {
  assert.equal(ROP3_SAVED_LANE_COUNT, 49);
  assert.equal(ROP3_SAVED_LANES.length, 49);
  const kg = ROP3_SAVED_LANES.filter((l) => l.record === 'kg_h');
  const dg = ROP3_SAVED_LANES.filter((l) => l.record === 'dg_u');
  const it = ROP3_SAVED_LANES.filter((l) => l.record === 'it_e');
  assert.equal(kg.length, 18);
  assert.equal(dg.length, 30);
  assert.equal(it.length, 1);
  assert.deepEqual(kg.map((l) => l.name), PROFILE_SAVE_FIELDS.map((f) => f.name));
  assert.deepEqual(dg.map((l) => l.name), RUN_SAVE_FIELDS.map((f) => f.name));
  for (const lane of [...kg, ...dg]) {
    const table = lane.record === 'kg_h'
      ? PROFILE_SAVE_FIELDS.find((f) => f.name === lane.name)
      : RUN_SAVE_FIELDS.find((f) => f.name === lane.name);
    assert.equal(lane.offset, table.offset, `${lane.name} offset mirrors the codec`);
    assert.equal(lane.width, table.width, `${lane.name} width mirrors the codec`);
    assert.equal(lane.kind, table.kind, `${lane.name} kind mirrors the codec`);
  }
  assert.equal(it[0].name, 'itemSlots');
  assert.equal(it[0].width, ITEM_SAVE_BYTES);
  assert.equal(ROP3_CHECKPOINT_KIND, 'room-checkpoint-rop3');
  assert.equal(ROP3_CHECKPOINT_VERSION, 1);
});

/* ---------------- 2. export: native bytes at native offsets ------------- */

test('exported lanes encode the native bytes at the fixture-word offsets (24 fields)', () => {
  const session = freshRoP3();
  plantRun(session);
  const checkpoint = exportRoP3Checkpoint(session);
  assert.deepEqual(checkpoint.unsourced, {}, 'the planted run is fully sourced');
  const { kg, dg, it } = encodeRoP3CheckpointLanes(checkpoint);
  assert.equal(kg.length, PROFILE_SAVE_BYTES);
  assert.equal(dg.length, RUN_SAVE_BYTES);
  assert.equal(it.length, ITEM_SAVE_BYTES);

  // Every lane's bytes sit at the FIXTURE's offset (never hardcoded here).
  const atKg = (name) => {
    const w = PROFILE_WORDS[name];
    return [...kg.subarray(w.offset, w.offset + w.width)];
  };
  const atDg = (name) => {
    const w = RUN_WORDS[name];
    return [...dg.subarray(w.offset, w.offset + w.width)];
  };
  assert.deepEqual(atDg('analogKey0'), [1, 2, 3, 4]);
  assert.equal(atDg('doorBytes')[7], 1);
  assert.equal(atDg('doorBytes')[0], 3);
  assert.equal(atDg('doorExistBytes')[7], 1);
  assert.equal(atDg('timelineBytes')[0], 5);
  assert.equal(atDg('timelineBytes')[40], 9);
  assert.equal(atDg('timelineBytes')[1], 0xff, 'untouched timeline cells stay 0xFF empties');
  assert.deepEqual(atDg('timelineCharBytes'), [1, 0, 2, 0]);
  assert.equal(dg[RUN_WORDS.timeCharCurIdx.offset], 2);
  assert.equal(dg[RUN_WORDS.timeTimeCurIdx.offset], 9);
  assert.equal(dg[RUN_WORDS.miniMapIdx.offset], 2, 'dg_u+0x19 = _iMiniMapIdx (saveDGameData @0x4e4b8)');
  assert.equal(atDg('eachMapSituBytes')[2], 4);
  assert.equal(atDg('norObjBytes')[100], 7);
  assert.equal(atDg('topObjBytes')[3], 2);
  assert.equal(atDg('topObjMotBytes')[10], 6);
  assert.equal(atDg('parObjBytes')[0], 1);
  assert.equal(atDg('zoneObjBytes')[151], 8);
  assert.equal(kg[PROFILE_WORDS.saveCnt.offset], 9);
  assert.equal(kg[PROFILE_WORDS.invenCnt.offset], 12);
  assert.equal(kg[PROFILE_WORDS.timeLCnt.offset], 3);
  assert.equal(kg[PROFILE_WORDS.compPercent.offset], 44);
  assert.equal(kg[PROFILE_WORDS.rankFlag.offset], 1);
  assert.deepEqual(atKg('listUpCharBytes'), [1, 0, 0, 4]);
  assert.deepEqual(atKg('showCharBytes'), [0, 6, 0, 0]);
  assert.deepEqual(atKg('miniMapBytes'), [0, 0, 0, 0, 0, 1]);
  // i64 lanes little-endian at their fixture offsets.
  const i64At = (bytes, off) => {
    let u = 0n;
    for (let i = 7; i >= 0; i -= 1) u = (u << 8n) | BigInt(bytes[off + i]);
    return Number(u);
  };
  assert.equal(i64At(kg, PROFILE_WORDS.rankFrameTimeMs.offset), 123456789);
  assert.equal(i64At(kg, PROFILE_WORDS.playTimeMs.offset), 54321);
  assert.equal(i64At(kg, PROFILE_WORDS.rankTimeMs.offset), 999999999);
  // The it_e lane: live 166 stores as native 0x00A6, empty tail is 0xFFFF.
  assert.deepEqual([...it.subarray(0, 4)], [0x01, 0x00, 0xa6, 0x00]);
  assert.deepEqual([...it.subarray(4)], new Array(28).fill(0xff));
  // And the lane table agrees with the fixture words on every offset.
  for (const lane of ROP3_SAVED_LANES) {
    if (lane.name === 'itemSlots') continue;
    const words = lane.record === 'kg_h' ? PROFILE_WORDS : RUN_WORDS;
    assert.equal(lane.offset, words[lane.name].offset, `${lane.name} offset matches the fixture`);
    assert.equal(lane.width, words[lane.name].width, `${lane.name} width matches the fixture`);
  }
});

/* ---------------- 3. import: identical checkpoint (diff = none) ---------- */

test('checkpoint round-trip: import restores every lane, diff is none', () => {
  const session = freshRoP3();
  plantRun(session);
  const before = exportRoP3Checkpoint(session);
  // Through JSON (the host envelope shape): the checkpoint must be JSON-safe.
  const wire = JSON.parse(JSON.stringify(before));
  const next = freshRoP3();
  importRoP3Checkpoint(next, wire);
  assert.equal(next.mapId, 5);
  assert.equal(next.game.saveCnt, 9);
  assert.equal(next.game.playTimeMs, 54321);
  assert.equal(next.game.doorBytes[7], 1);
  assert.equal(next.game.doorExistBytes[7], 1);
  assert.equal(next.game.timelineBytes[0], 5);
  assert.equal(next.game.timelineBytes[40], 9);
  assert.equal(next.game.timelineBytes[1], 0xff);
  assert.equal(next.game.timeCharCurIdx, 2);
  assert.equal(next.game.miniMapIdx, 2);
  assert.equal(next.game.norObjBytes[100], 7);
  assert.equal(next.game.zoneObjBytes[151], 8);
  assert.equal(next.game.timer2.limitMs, 180000);
  assert.equal(next.game.timer2.paused, true, 'clocks re-arm paused (native load order)');
  assert.deepEqual(next.game.itemSlots, [1, 166]);
  assert.deepEqual(next.profile.endings, [0x08, 0, 0, 0]);
  assert.ok(next.effects.some((e) => e.type === 'checkpointLoad' && e.mapId === 5));
  const after = exportRoP3Checkpoint(next);
  assert.deepEqual(diffRoP3Checkpoint(before, after), []);
  assert.equal(driftLineForRoP3(before, after), 'drift: none');
});

/* ---------------- 4. install order: banks BEFORE enterMap --------------- */

test('import installs every bank BEFORE the map enter (pack-2 D7 lesson)', () => {
  const session = freshRoP3();
  plantRun(session);
  const checkpoint = exportRoP3Checkpoint(session);
  const next = freshRoP3();
  let seenAtEnter = null;
  const realEnter = next.enterMap.bind(next);
  next.enterMap = (mapId) => {
    // Snapshot the live banks at the moment entry STARTS (before the call).
    seenAtEnter = {
      mapId,
      doorBytes: [...next.game.doorBytes],
      doorExistBytes: [...next.game.doorExistBytes],
      timelineBytes: [...next.game.timelineBytes],
      norObjBytes: [...next.game.norObjBytes],
      eachMapSituBytes: [...next.game.eachMapSituBytes],
      saveCnt: next.game.saveCnt,
      playTimeMs: next.game.playTimeMs,
    };
    return realEnter(mapId);
  };
  importRoP3Checkpoint(next, checkpoint);
  assert.ok(seenAtEnter, 'entry ran during import');
  assert.equal(seenAtEnter.mapId, 5);
  assert.deepEqual(seenAtEnter.doorBytes, checkpoint.doorBytes, 'door bank installed before entry');
  assert.deepEqual(seenAtEnter.doorExistBytes, checkpoint.doorExistBytes);
  assert.deepEqual(seenAtEnter.timelineBytes, checkpoint.timelineBytes, 'timeline bank installed before entry');
  assert.deepEqual(seenAtEnter.norObjBytes, checkpoint.norObjBytes);
  assert.deepEqual(seenAtEnter.eachMapSituBytes, checkpoint.eachMapSituBytes);
  assert.equal(seenAtEnter.saveCnt, 9);
  assert.equal(seenAtEnter.playTimeMs, 54321);
});

/* ---------------- 5. seam-key symmetry (pack-4 pattern) ------------------ */

test('seam-key symmetry: ROP3_SAVED_LANES names equal the checkpoint wire keys', () => {
  const session = freshRoP3();
  plantRun(session);
  const checkpoint = exportRoP3Checkpoint(session);
  const wire = Object.keys(checkpoint).filter((k) => k !== 'kind' && k !== 'version' && k !== 'unsourced');
  assert.deepEqual([...wire].sort(), ROP3_SAVED_LANES.map((l) => l.name).sort());
  assert.equal(checkpoint.kind, ROP3_CHECKPOINT_KIND);
  assert.equal(checkpoint.version, ROP3_CHECKPOINT_VERSION);
  assert.deepEqual(ROP3_SAVED_LANE_BY_NAME.doorBytes, { name: 'doorBytes', record: 'dg_u', offset: 0x1af, width: 0x45, kind: 'bytes' });
});

/* ---------------- 6. fail closed BY NAME (never a silent 0) ------------- */

test('unsourced cells export native-init AND are named in checkpoint.unsourced', () => {
  const session = freshRoP3();
  plantRun(session);
  delete session.game.doorBytes;
  delete session.game.timelineBytes;
  delete session.game.saveCnt;
  delete session.game.playTimeMs;
  delete session.game.tickTimeS;
  const checkpoint = exportRoP3Checkpoint(session);
  assert.deepEqual(checkpoint.doorBytes, new Array(ROP3_SAVE_BANK_WIDTHS.doorBytes).fill(0));
  assert.deepEqual(checkpoint.timelineBytes, new Array(ROP3_SAVE_BANK_WIDTHS.timelineBytes).fill(0xff));
  assert.equal(checkpoint.saveCnt, 0);
  assert.equal(checkpoint.playTimeMs, 0);
  assert.equal(checkpoint.tickTime, -1, 'disarmed sentinel, not 0');
  for (const name of ['doorBytes', 'timelineBytes', 'saveCnt', 'playTimeMs', 'tickTime']) {
    assert.ok(typeof checkpoint.unsourced[name] === 'string' && checkpoint.unsourced[name].length > 0,
      `${name} fails closed BY NAME (got ${JSON.stringify(checkpoint.unsourced[name])})`);
  }
  // Same values from different provenance still differ.
  const full = exportRoP3Checkpoint(freshRoP3());
  assert.ok(diffRoP3Checkpoint(checkpoint, full).includes('unsourced'));
  assert.equal(driftLineForRoP3(checkpoint, checkpoint), 'drift: none');
});

/* ---------------- 7. no transient containers ride ----------------------- */

test('the checkpoint exports no transient containers', () => {
  const session = freshRoP3();
  plantRun(session);
  session.game.doors = [{ x: 1, y: 2, state: 1 }];
  session.game.zones = [{ x: 0, y: 0 }];
  session.game.parObjs = [{ x: 1 }];
  session.game.timeline = [{ charIdx: 0, evtIdx: 0, data: 5 }];
  session.game.topObjMot = [1, 2, 3];
  const checkpoint = exportRoP3Checkpoint(session);
  for (const lane of ROP3_CHECKPOINT_EXCLUDED) {
    assert.ok(!(lane in checkpoint), `checkpoint must not carry ${lane}`);
  }
  assert.equal(checkpoint.timelineBytes[0], 5, 'the BANK rides; the op106 records do not');
});

/* ---------------- 8. kg_h seam: projection reads + landing lands --------- */

test('saves.js seam: the kg_h lanes project live values and land on live keys', () => {
  const session = freshRoP3();
  const g = plantRun(session);
  const projected = projectProfileSave(g, session.profile);
  assert.equal(projected.saveCnt, 9);
  assert.equal(projected.invenCnt, 12);
  assert.equal(projected.timeLCnt, 3);
  assert.equal(projected.compPercent, 44);
  assert.equal(projected.rankFlag, 1);
  assert.equal(projected.rankFrameTimeMs, 123456789);
  assert.deepEqual(projected.listUpCharBytes, [1, 0, 0, 4]);
  assert.deepEqual(projected.showCharBytes, [0, 6, 0, 0]);
  assert.deepEqual(projected.miniMapBytes, [0, 0, 0, 0, 0, 1]);
  assert.equal(projected.playTimeMs, 54321);
  assert.equal(projected.rankTimeMs, 999999999);
  // Through the codec bytes and back onto a wiped game (both load modes).
  const stored = encodeProfileSave(projected);
  assert.equal(stored.length, PROFILE_SAVE_BYTES);
  for (const full of [true, false]) {
    const target = freshRoP3().game;
    const targetProfile = freshRoP3().profile;
    applyProfileSave(target, targetProfile, decodeProfileSave(stored), { full });
    assert.equal(target.saveCnt, 9, `full=${full}`);
    assert.equal(target.compPercent, 44, `full=${full}`);
    assert.equal(target.rankFrameTimeMs, 123456789, `full=${full}`);
    assert.deepEqual(target.listUpCharBytes, [1, 0, 0, 4], `full=${full}`);
    assert.deepEqual(target.showCharBytes, [0, 6, 0, 0], `full=${full}`);
    assert.deepEqual(target.miniMapBytes, [0, 0, 0, 0, 0, 1], `full=${full}`);
    assert.equal(target.playTimeMs, 54321, `full=${full}`);
    assert.equal(target.rankTimeMs, 999999999, `full=${full}`);
  }
});

/* ---------------- 9. lanes survive the records round-trip --------------- */

test('lanes object survives encodeRoP3CheckpointLanes/decodeRoP3CheckpointLanes', () => {
  const session = freshRoP3();
  plantRun(session);
  const checkpoint = exportRoP3Checkpoint(session);
  const lanes = {};
  for (const lane of ROP3_SAVED_LANES) lanes[lane.name] = checkpoint[lane.name];
  const back = decodeRoP3CheckpointLanes(encodeRoP3CheckpointLanes(lanes));
  for (const lane of ROP3_SAVED_LANES) {
    assert.deepEqual(back[lane.name], lanes[lane.name], `${lane.name} survives the records`);
  }
});

/* ---------------- 10. import fails closed before mutating --------------- */

test('import validates before mutating: bad kind/map/lane leaves the session untouched', () => {
  const session = freshRoP3();
  plantRun(session);
  const checkpoint = exportRoP3Checkpoint(session);
  const next = freshRoP3();
  next.game.heroChar = 4;
  const before = JSON.stringify({ heroChar: next.game.heroChar, saveCnt: next.game.saveCnt });
  assert.throws(() => importRoP3Checkpoint(next, { ...checkpoint, kind: 'room-checkpoint' }), /unsupported checkpoint/);
  assert.throws(() => importRoP3Checkpoint(next, { ...checkpoint, mapId: 99 }), /unknown map/);
  assert.throws(() => importRoP3Checkpoint(next, { ...checkpoint, doorBytes: new Array(70).fill(0) }), /past the 69-byte/);
  assert.throws(() => importRoP3Checkpoint(next, { ...checkpoint, saveCnt: 300 }), /must be a u8/);
  assert.throws(() => importRoP3Checkpoint(next, { ...checkpoint, itemSlots: new Array(17).fill(1) }), /at most 16 slots/);
  assert.equal(JSON.stringify({ heroChar: next.game.heroChar, saveCnt: next.game.saveCnt }), before);
  // And the export/import guards: a busy room throws on both sides.
  next.funcQueue.push({ id: 0, pc: 0, instructions: [] });
  assert.throws(() => exportRoP3Checkpoint(next), /room not idle/);
  assert.throws(() => importRoP3Checkpoint(next, checkpoint), /room busy/);
});

test('[P3-C31] miniMapIdx lane: the RAW byte (255 survives), never the minigame slot; a real map load re-stamps over it', () => {
  const session = freshRoP3();
  plantRun(session);
  session.game.miniMapIdx = 0xff; // scene 120's SCR[5], stored raw
  session.game.miniIdx = 10;      // a retained Grasp slot must not leak into the lane
  const checkpoint = exportRoP3Checkpoint(session);
  assert.equal(checkpoint.miniMapIdx, 255);
  assert.ok(!('miniMapIdx' in checkpoint.unsourced));
  const { dg } = encodeRoP3CheckpointLanes(checkpoint);
  assert.equal(dg[RUN_WORDS.miniMapIdx.offset], 0xff);
  const next = freshRoP3();
  importRoP3Checkpoint(next, JSON.parse(JSON.stringify(checkpoint)));
  assert.equal(next.game.miniMapIdx, 255, 'loadDGameData @0x4dfac (no SCR header to re-stamp)');
  assert.equal(next.game.miniIdx, -1, 'the minigame slot is no save lane');
  assert.deepEqual(diffRoP3Checkpoint(checkpoint, exportRoP3Checkpoint(next)), []);
  const world = loadWorld(); // continue order on REAL scenes: the loaded byte, then Map_loadMap's stamp
  for (const [scene, b5] of [[120, 255], [2, 1], [41, 10], [63, 7], [165, 44]]) {
    const s = newSession(world);
    importRoP3Checkpoint(s, { ...exportRoP3Checkpoint(newSession(world)), mapId: scene, miniMapIdx: 3 });
    assert.equal(s.game.miniMapIdx, b5, `scene ${scene}: SCR[5] wins over the loaded 3`);
  }
  delete session.game.miniMapIdx;
  const absent = exportRoP3Checkpoint(session);
  assert.equal(absent.miniMapIdx, 0);
  assert.match(absent.unsourced.miniMapIdx, /miniMapIdx/, 'fails closed BY NAME');
});

