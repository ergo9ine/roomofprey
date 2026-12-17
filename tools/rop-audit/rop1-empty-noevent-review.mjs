#!/usr/bin/env node
// Historical generic hit-test isolation probe for the 16 eventless cases
// (10 secondary-only, 6 empty-frame) plus the known blocker. Sampling
// rectangles here are the legacy generic `spriteCollisionRect` model from
// before QA-05, explicitly separate from the corrected native
// cursor-contact geometry that `collisionCases` now reports (`c.model` is
// that zero-extent contact rect for these targets). Original setters
// build explicit isolation controls; these are NOT earned/native playthroughs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readAssetVfs, nameHash } from './rop1-assets-fast-audit.mjs';
import { readPack1ApkMember } from './rop1-opening-resource-fast-audit.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { collisionCases, COLLISION_CALLS } from './rop1-object-collision-cpu-audit.mjs';
import { signedOverlap } from './rop1-noevent-priority-cpu-audit.mjs';
import { readEndingPlans, replayEnding } from './rop1-all-endings-review.mjs';
import { objectRunnerFiles } from './rop1-residual-object-review.mjs';
import { validateCallTrace } from './rop1-residual-timer-review.mjs';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';
import { runCpuJob, sha } from './rop1-cpu-render-harness.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), WORKSPACE = resolve(HERE, '../..');
export const ZONE_EVENT = 42;
export const TARGET_KEYS = ['0/1/0', '0/1/1', '1/0/0', '1/0/1', '3/0/0', '3/0/1', '4/3/0', '4/3/1',
  '43/0/0', '44/0/0', '45/0/0', '46/0/0', '48/2/0', '49/0/0', '107/0/0', '107/0/1'];
export const CURSOR_QUERIES = ['getCursorX', 'getCursorY', 'getCursorColX', 'getCursorColY', 'getCursorColW', 'getCursorColH', 'Cursor_getCurEvtNum'];
const key = c => `${c.map}/${c.index}/${c.motion}`;
export function emptyNoeventContract(bytes) {
  const n = readReviewedNative(bytes), word = at => n.read(at, 4).readUInt32LE();
  // The target predicate rejects either ZERO extent before coordinate tests.
  for (const [at, value] of [[0x2ffa0, 0xe3540000], [0x2ffa4, 0x135c0000], [0x2ffa8, 0x0a000002],
    [0x2ffb8, 0xe3a00000], [0x39cd0, 0xe5911024], [0x306d4, 0x0affffe5], [0x30704, 0x0affffd9]]) assert.equal(word(at), value);
  for (let i = 0; i < 4; i++) {
    assert.equal(word(0x5cb14 + i * 12), 0xe5903028 + i * 4);
    assert.equal(word(0x5cb18 + i * 12), 0xe19100d3); // signed byte indexed by motion, not animation time
  }
  return { guest_sha256: n.sha256, spans: [[0x2ff8c, 100], [0x30510, 0x374], [0x39a80, 1464], [0x5cb14, 48], [0x5d604, 436]]
    .map(([address, size]) => ({ address, size, sha256: sha(n.read(address, size)) })) };
}
/**
 * Legacy generic collision model exactly as `collisionCases` computed it
 * before QA-05 (frame-0 `spriteCollisionRect` union, sequence-0 fallback,
 * then hit-radius box). Historical diagnostic only for this probe; the
 * production contact geometry remains `collisionCases`' default model.
 */
export function legacyGenericCollisionModel(m, c) {
  const map = m.mapsJson.maps.find(x => x.id === c.map); assert.ok(map);
  const sprite = map.sprites[c.index]; assert.ok(sprite); assert.equal(sprite.resourceId, c.resource);
  const def = m.sprites.get(m.actions.mapSpriteName(sprite.resourceId));
  const frame = def?.parsed?.sequences?.[c.motion]?.frames?.[0];
  const explicit = !!frame, rect = m.actions.spriteCollisionRect(def, sprite.x, sprite.y, c.motion);
  const fallback = explicit ? null : m.actions.spriteCollisionRect(def, sprite.x, sprite.y, 0);
  const radius = m.actions.SPRITE_HIT_RADIUS;
  return explicit ? rect : fallback ?? { x: sprite.x - radius, y: sprite.y - radius, w: radius * 2, h: radius * 2 };
}
export function selectEmptyNoevents(m, corpus, geometry, records) {
  assert.equal(geometry.original_map_digest, corpus.raw_map_digest);
  const fresh = collisionCases(m, corpus, m.mapsJson.maps.map(m => m.id));
  const rows = fresh.map(c => {
    const found = geometry.rows.filter(g => key(g) === key(c)); assert.equal(found.length, 1);
    for (const field of Object.keys(c)) assert.deepEqual(found[0][field], c[field], `Geometry drift ${key(c)} ${field}`);
    return found[0];
  });
  assert.equal(rows.length, geometry.rows.length);
  // Select on verified geometry, not on the historical mismatch flag: the
  // native contact model and the native rect are both zero-extent and
  // matched, while the separate legacy generic model is a positive rect.
  // That generic difference is exactly the 16 historical cases.
  const enriched = rows.map(c => ({ ...c, generic_model: legacyGenericCollisionModel(m, c) }));
  const candidates = enriched.filter(c => c.equal === true && c.native_zero_extent === true
    && (c.native.w === 0 || c.native.h === 0) && c.model && (c.model.w === 0 || c.model.h === 0)
    && c.model_mode === 'native-contact-empty-sequence'
    && c.generic_model && c.generic_model.w > 0 && c.generic_model.h > 0);
  assert.deepEqual(candidates.map(key), TARGET_KEYS);
  const control = enriched.find(c => key(c) === '32/3/0'); assert.ok(control);
  return [...candidates, control].map(c => {
    const map = m.mapsJson.maps.find(x => x.id === c.map), placed = map.sprites[c.index]; assert.equal(placed.eventId, null);
    const name = m.actions.mapSpriteName(c.resource), def = m.sprites.get(name), seq = def.parsed.sequences[c.motion];
    const record = records.find(r => r.hash === nameHash(name)); assert.ok(record); assert.equal(record.sha256, def.sha256);
    assert.equal(sha(record.bytes), record.sha256); assert.equal(record.bytes.length, record.size);
    assert.equal(seq.frames.length, seq.frameCount); assert.ok([0, 1].includes(seq.frameCount), 'Later frames require a separate audit');
    assert.equal(record.bytes[def.parsed.sequenceStart + seq.offset], seq.frameCount);
    for (const frame of seq.frames) {
      assert.equal(frame.directions.length, 4);
      for (const d of frame.directions) for (const col of [d.collisionA, d.collisionB]) {
        assert.equal(record.bytes.subarray(col.offset, col.offset + (col.present ? 4 : 1)).toString('hex'), col.hex);
        if (!col.present) assert.equal(col.hex, '7f');
        else assert.deepEqual([col.x, col.y, col.width, col.height], [record.bytes.readInt8(col.offset), record.bytes.readInt8(col.offset + 1),
          record.bytes[col.offset + 2] + 1, record.bytes[col.offset + 3] + 1]);
      }
    }
    const empty = key(c) !== key(control);
    if (empty) {
      assert.ok(c.native.w === 0 || c.native.h === 0);
      assert.ok(c.generic_model && c.generic_model.w > 0 && c.generic_model.h > 0, 'Legacy generic sampling rect must be positive');
      assert.ok(seq.frames.every(f => f.directions.every(d => d.collisionA.present === false)));
    } else { assert.deepEqual([c.native.w, c.native.h], [-1, -1]); assert.equal(c.native_zero_extent, false); assert.equal(c.equal, true); }
    return { ...c, key: key(c), lane: empty ? 'empty-target' : 'known-blocker-control', map_record: map,
      resource_proof: { name, sha256: record.sha256, size: record.size, sequence_offset: def.parsed.sequenceStart + seq.offset,
        frame_count: seq.frameCount, frames: seq.frames.map(f => f.directions.map(d => ({ A: d.collisionA, B: d.collisionB }))) } };
  });
}
export function isolationFixture(m, c) {
  // Nine representative coordinates are controls, not an all-coordinate sweep.
  // The general zero-size conclusion comes from the reviewed native predicate.
  // Historical probe only: empty targets sample around their separate
  // legacy generic rect (`generic_model`, the pre-QA-05 model), never the
  // corrected native contact model `c.model`, which is zero-extent here.
  // The native side of this probe remains `c.native`.
  const empty = c.lane === 'empty-target', rect = empty ? c.generic_model : c.native;
  assert.ok(rect && rect.w !== 0 && rect.h !== 0);
  const dims = m.originalContext.imageDimensions[c.map_record.imageId]; assert.ok(dims);
  const axis = (pos, size, max) => { const lo = Math.max(4, pos - 10 - Number(empty)), hi = Math.min(max - 10, pos + size + 4 + Number(empty));
    assert.ok(hi - lo >= 2, 'Need three distinct valid cursor positions'); return [lo, Math.floor((lo + hi) / 2), hi]; };
  const points = axis(rect.x, rect.w, dims.w).flatMap(x => axis(rect.y, rect.h, dims.h).map(y => ({ x, y })));
  assert.equal(new Set(points.map(p => JSON.stringify(p))).size, 9);
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const zone = { x: Math.min(...xs) - 4, y: Math.min(...ys) - 4, w: Math.max(...xs) - Math.min(...xs) + 14,
    h: Math.max(...ys) - Math.min(...ys) + 14, eventId: ZONE_EVENT, enabled: true };
  const snapshot = { objShow: Object.fromEntries(c.map_record.sprites.map((_, i) => [`5:${i}`, i === c.index])),
    spriteMotions: { [c.index]: c.motion }, zones: [zone], doors: [] };
  const shown = points.map(p => m.actions.hitTest(p, snapshot, c.map_record, m.sprites));
  snapshot.objShow[`5:${c.index}`] = false;
  const hidden = points.map(p => m.actions.hitTest(p, snapshot, c.map_record, m.sprites));
  assert.ok([...shown, ...hidden].every(hit => hit?.kind === 'zone' && hit.eventId === ZONE_EVENT && hit.index === 0));
  assert.ok(points.every(p => signedOverlap(p, c.native) === !empty));
  return { ...c, cursor_bounds: { min_x: 4, min_y: 4, max_x: dims.w - 10, max_y: dims.h - 10 }, zone,
    points: points.map((world, i) => ({ world, model_shown: shown[i], model_hidden: hidden[i] })) };
}
function query(world) {
  return [{ call: 'Cursor_moveDirectX', args: [world.x] }, { call: 'Cursor_moveDirectY', args: [world.y] },
    ...CURSOR_QUERIES.slice(0, 6).map(call => ({ call })), { call: 'Cursor_CheckObject' }, { call: 'Cursor_getCurEvtNum' }];
}
export function emptyNoeventCommands(cases) {
  assert.ok(cases.length >= 1 && cases.length <= 4); const out = ROOM_BOOT.map(call => ({ call }));
  for (const c of cases) {
    out.push({ call: 'onMsgLoadMap', args: [c.map] }, { call: 'Cursor_InitCursorValue' });
    for (const [i] of c.map_record.doors.entries()) out.push({ call: 'Objects_moveXY', args: [4, i, 10000, 10000] },
      { call: 'EvtObject_SetDoorWH', args: [i, 0, 0, 0] });
    for (const [i] of c.map_record.sprites.entries()) out.push({ call: 'Objects_setShow', args: [5, i, Number(i === c.index)] });
    out.push({ call: 'AniObject_SetMotion', args: [c.index, c.motion] },
      { call: 'EvtObject_makeZoneObj', args: [c.zone.x, c.zone.y, c.zone.w, c.zone.h, ZONE_EVENT] }, { call: 'Objects_setShow', args: [6, 0, 1] });
    for (const [kind, index] of [[5, c.index], [6, 0]]) for (const call of COLLISION_CALLS) out.push({ call, args: [kind, index] });
    for (const p of c.points) out.push({ call: 'checkCollision', args: [p.world.x - 4, p.world.y - 4, 14, 14, c.native.x, c.native.y, c.native.w, c.native.h] });
    for (const visible of [true, false]) {
      out.push({ call: 'Objects_setShow', args: [5, c.index, Number(visible)] }, { read: { symbol: '_cAniObj', size: c.map_record.sprites.length * 44 } });
      for (const p of c.points) out.push(...query(p.world));
    }
  }
  assert.ok(out.every(c => !c.write && !c.watch)); return out;
}
export function compareEmptyNoevents(cases, native) {
  validateCallTrace(emptyNoeventCommands(cases), native);
  assert.deepEqual(native.observed_calls, []);
  assert.ok(native.observations.filter(o => o.call).every(o => Number.isInteger(o.r0) && o.r0 >= 0 && o.r0 <= 0xffffffff));
  const reads = native.observations.filter(o => o.read), geometry = native.observations.filter(o => COLLISION_CALLS.includes(o.call));
  const checks = native.observations.filter(o => o.call === 'checkCollision'), queries = native.observations.filter(o => CURSOR_QUERIES.includes(o.call));
  assert.equal(reads.length, cases.length * 2); assert.equal(geometry.length, cases.length * 8);
  assert.equal(checks.length, cases.reduce((n, c) => n + c.points.length, 0)); assert.equal(queries.length, checks.length * 14);
  let ci = 0, qi = 0;
  return cases.map((c, i) => {
    const rects = [c.native, c.zone].map((expected, j) => {
      const values = geometry.slice(i * 8 + j * 4, i * 8 + j * 4 + 4); assert.deepEqual(values.map(v => v.call), COLLISION_CALLS);
      const actual = Object.fromEntries(['x', 'y', 'w', 'h'].map((k, t) => [k, values[t].r0 | 0]));
      assert.deepEqual(actual, Object.fromEntries(['x', 'y', 'w', 'h'].map(k => [k, expected[k]]))); return actual;
    });
    const direct = c.points.map(() => checks[ci++].r0); assert.ok(direct.every(x => x === Number(c.lane === 'known-blocker-control')));
    const states = [true, false].map((visible, j) => {
      const read = reads[i * 2 + j], buf = Buffer.from(read.hex, 'hex');
      assert.deepEqual(read.read, { symbol: '_cAniObj', size: c.map_record.sprites.length * 44 }); assert.equal(buf.length, read.read.size);
      for (const [si, p] of c.map_record.sprites.entries()) {
        const at = si * 44;
        assert.deepEqual([buf.readInt16LE(at), buf.readInt16LE(at + 2), buf.readInt32LE(at + 4), buf[at + 16], buf.readInt32LE(at + 28)],
          [p.x, p.y, p.resourceId, Number(visible && si === c.index), p.eventId ?? -999]);
        if (si === c.index) assert.equal(buf.readInt32LE(at + 36), c.motion);
      }
      const points = c.points.map(p => {
        const values = queries.slice(qi, qi += 7); assert.deepEqual(values.map(v => v.call), CURSOR_QUERIES);
        const nums = values.map(v => v.r0 | 0);
        assert.deepEqual(nums.slice(0, 6), [p.world.x, p.world.y, p.world.x - 4, p.world.y - 4, 14, 14]);
        const expected = visible && c.lane === 'known-blocker-control' ? -999 : ZONE_EVENT, model = visible ? p.model_shown : p.model_hidden;
        return { world: p.world, native_event: nums[6], model_event: model.eventId, expected_native: expected,
          contract_equal: nums[6] === expected, model_equal: nums[6] === model.eventId };
      });
      return { visible, points };
    });
    return { key: c.key, lane: c.lane, native_rectangle: rects[0], zone_rectangle: rects[1], direct_collision: direct, states };
  });
}
export async function observeEarnedEmptyStates(root, m, corpus, cases) {
  const { plans, prefix, inputs } = await readEndingPlans(root), keys = new Set(cases.filter(c => c.lane === 'empty-target').map(c => c.key));
  const found = new Map(), routes = []; let idle = 0;
  for (let id = 0; id < 18; id++) {
    const result = replayEnding(m, corpus, id, plans.get(id), prefix, { onBeforeAction(s, source) {
      const snap = s.snapshot(); if (!m.actions.isRoomIdle(snap) || snap.cursorVisible === false || s.game.cursorVisible === false) return;
      idle++;
      for (const p of m.actions.resolveSceneLayout(s.mapsById.get(s.mapId), snap).sprites) {
        const k = `${s.mapId}/${p.index}/${p.seq}`;
        if (p.visible && keys.has(k) && !found.has(k)) found.set(k, { key: k, source, position: { x: p.x, y: p.y } });
      }
    } });
    assert.equal(result.review, null); routes.push({ ending: id, actions: result.rows.length });
  }
  assert.ok([...inputs].every(([p, h]) => sha(readFileSync(resolve(root, p))) === h));
  return { routes, idle_visits: idle, earned_visible: [...found.values()], not_earned_visible: [...keys].filter(k => !found.has(k)), input_sha256: Object.fromEntries(inputs) };
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true }));
async function main() {
  let root = process.cwd(), output, index = resolve(WORKSPACE, 'docs/rop1-collision-evidence-2026-09-23.json');
  const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) { const k = args[i];
    assert.ok(['--root', '--output', '--geometry-index'].includes(k) && !flags.has(k) && args[i + 1] && !args[i + 1].startsWith('--')); flags.add(k);
    const p = resolve(args[++i]); if (k === '--root') root = p; else if (k === '--output') output = p; else index = p;
  }
  assert.ok(output && !existsSync(output)); const started = performance.now(), before = fingerprint(root), files = objectRunnerFiles();
  const indexBytes = readFileSync(index), seal = JSON.parse(indexBytes), geometryPath = resolve(WORKSPACE, seal.collision.path), geometryBytes = readFileSync(geometryPath), geometry = JSON.parse(geometryBytes);
  assert.equal(sha(geometryBytes), seal.collision.sha256); assert.equal(seal.source_fingerprint, before.fingerprint);
  assert.equal(geometry.source_before.fingerprint, before.fingerprint); assert.equal(geometry.source_after.fingerprint, before.fingerprint); assert.deepEqual(geometry.errors, []);
  const contract = emptyNoeventContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'));
  const vfs = readPack1ApkMember(apk, 'assets/data.vfs.mp3'), records = readAssetVfs(vfs);
  let cases = [], earned = null, error = null, next = 0; const jobs = [];
  try {
    cases = selectEmptyNoevents(m, corpus, geometry, records).map(c => isolationFixture(m, c));
    earned = await observeEarnedEmptyStates(root, m, corpus, cases);
    console.log(JSON.stringify({ phase: 'earned-states', cases: cases.length, visible: earned.earned_visible.length, idle: earned.idle_visits }));
    const chunks = []; for (let i = 0; i < cases.length; i += 4) chunks.push(cases.slice(i, i + 4));
    await Promise.all([0, 1].map(async () => { while (next < chunks.length) {
      const i = next++, commands = emptyNoeventCommands(chunks[i]), path = `${output}.native-${i}.json`;
      const job = { path, keys: chunks[i].map(c => c.key), commands_sha256: sha(JSON.stringify(commands)), rows: [], error: null }; jobs[i] = job;
      try {
        const native = await runCpuJob(root, commands, path);
        Object.assign(job, { sha256: sha(readFileSync(path)), status: native.status, guest_sha256: native.guest_sha256, runtime: native.runtime_before, calls: native.calls.length });
        assert.equal(native.guest_sha256, contract.guest_sha256); assert.deepEqual(native.runtime_before, native.runtime_after);
        job.rows = compareEmptyNoevents(chunks[i], native);
      } catch (e) { job.error = e.stack; }
      console.log(JSON.stringify({ phase: 'native-empty-noevent', index: i, cases: job.rows.length, error: job.error }));
    } }));
  } catch (e) { error = e.stack; }
  const rows = jobs.flatMap(j => j.rows), points = rows.flatMap(r => r.states.flatMap(s => s.points)), after = fingerprint(root), filesAfter = objectRunnerFiles();
  const sealed = before.fingerprint === after.fingerprint && JSON.stringify(files) === JSON.stringify(filesAfter) && sha(indexBytes) === sha(readFileSync(index)) && sha(geometryBytes) === sha(readFileSync(geometryPath));
  const complete = sealed && !error && !jobs.some(j => j.error) && cases.length === 17 && rows.length === cases.length && points.every(p => p.contract_equal);
  const result = { schema_version: 1, pack: 1, audit_kind: 'remaining-empty-eventless-collision-isolation', full_pack_parity: 'NOT_PROVEN',
    status: complete ? 'DECLARED_EMPTY_TARGETS_DO_NOT_OCCLUDE' : 'INCOMPLETE', source_before: before, source_after: after,
    runner_files_before: files, runner_files_after: filesAfter, runner_sha256_before: sha(JSON.stringify(files)), runner_sha256_after: sha(JSON.stringify(filesAfter)),
    input: { geometry_path: geometryPath, geometry_sha256: sha(geometryBytes), index_sha256: sha(indexBytes), apk_sha256: sha(apk), vfs_sha256: sha(vfs), original_map_digest: corpus.raw_map_digest },
    contract, cases, earned, jobs, error, sealed, summary: { empty_targets: cases.filter(c => c.lane === 'empty-target').length,
      blocker_controls: cases.filter(c => c.lane === 'known-blocker-control').length, compared_cases: rows.length, selection_comparisons: points.length,
      selection_contract_mismatches: points.filter(p => !p.contract_equal).length,
      empty_target_web_mismatches: rows.filter(r => r.lane === 'empty-target').flatMap(r => r.states.flatMap(s => s.points)).filter(p => !p.model_equal).length,
      known_blocker_web_mismatches: rows.filter(r => r.lane === 'known-blocker-control').flatMap(r => r.states.flatMap(s => s.points)).filter(p => !p.model_equal).length },
    limits: ['Explicit native API inputs isolate targets and a supplied zone; no normal/native story execution credit',
      'Nine coordinates per target with shown/hidden controls are samples; the general non-occlusion claim uses native zero-extent code and complete 0/1-frame metadata',
      'The web hitTest is invoked on controlled layouts; 18 earned routes only inventory actual visible occurrences separately',
      'Legacy generic sampling rectangles (generic_model) are a separate historical diagnostic from the corrected native cursor-contact geometry (model/native)',
      'No OK dispatch to the synthetic zone, no map-edge/Android input or final pixels/audio certification',
      'These 16 declared map/object/motion cases do not resolve all hit tests, other motion sequences or other consumers of sprite geometry'], duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, summary: result.summary, error, sealed, duration_ms: result.duration_ms })); process.exitCode = complete ? 0 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
