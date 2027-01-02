#!/usr/bin/env node
// Original getEvtObjCol* on actual authored sprite/motion resources. Loader
// and motion inputs are supplied; no claim of native fresh-play reachability.
// The model rectangle is the actual Pack 1 native cursor-contact rectangle
// (`nativeSequenceCollisionRect`, used by `scanNativeContactSprites`):
// last present direction-1 A across the sequence, signed 8-bit offsets and
// sizes, zero extent when no frame presents A. It is NOT the generic
// scene-layout `hitTest`/`spriteCollisionRect` frame-0 A/B union; the
// earned-hit lane below keeps that separate path separate.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';
import { runCpuJob, sha } from './rop1-cpu-render-harness.mjs';
import { readEndingPlans, replayEnding } from './rop1-all-endings-review.mjs';
import { nativeCursorContactRect, signedByte } from './rop1-predicate-projection.mjs';
export { nativeCursorContactRect };
const HERE = dirname(fileURLToPath(import.meta.url));
export const COLLISION_CALLS = ['getEvtObjColX', 'getEvtObjColY', 'getEvtObjColW', 'getEvtObjColH'];
export function collisionCases(m, corpus, ids, contactRect = nativeCursorContactRect) {
  const cases = [];
  for (const id of ids) {
    const map = m.mapsJson.maps.find(map => map.id === id); assert.ok(map);
    for (let index = 0; index < map.sprites.length; index++) {
      const sprite = map.sprites[index], def = m.sprites.get(m.actions.mapSpriteName(sprite.resourceId));
      const motions = [...new Set([0, ...corpus.sites.filter(s => s.map === id && s.opcode === 30 && s.operands[0] === index).map(s => s.operands[1])])].sort();
      for (const motion of motions) {
        const sequence = def?.parsed?.sequences?.[motion], frame = sequence?.frames?.[0];
        assert.ok(sequence && (frame && Array.isArray(frame.directions) || sequence.frameCount === 0 && sequence.frames.length === 0), 'Unknown motion metadata');
        // No frame-0 union, sequence-0 fallback or radius substitute: an
        // empty/B-only sequence keeps the native zero extent at the sprite
        // position, and signed sizes (e.g. width 236) stay negative.
        const model = contactRect(def, sprite.x, sprite.y, motion);
        const hasNativeA = sequence.frames.some(f => f?.directions?.[0]?.collisionA?.present === true);
        cases.push({ map: id, index, resource: sprite.resourceId, motion, model, model_mode: hasNativeA ? 'native-contact-sequence' : 'native-contact-empty-sequence',
          frame_count: sequence.frameCount, collision_records: frame?.directions.map(d => ({ collisionA: d.collisionA, collisionB: d.collisionB })) ?? [],
          authored_sites: corpus.sites.filter(s => s.map === id && s.opcode === 30 && s.operands[0] === index && s.operands[1] === motion) });
      }
    }
  }
  assert.ok(cases.length); return cases;
}
export function collisionCommands(cases) {
  const out = ROOM_BOOT.map(call => ({ call })); let map;
  for (const c of cases) {
    if (map !== c.map) { map = c.map; out.push({ call: 'onMsgLoadMap', args: [map] }); }
    out.push({ call: 'AniObject_SetMotion', args: [c.index, c.motion] });
    for (const call of COLLISION_CALLS) out.push({ call, args: [5, c.index] });
  }
  return out;
}
export function compareCollisions(cases, result) {
  assert.equal(result.status, 'CALLS_RETURNED');
  const values = result.observations.filter(r => COLLISION_CALLS.includes(r.call)); assert.equal(values.length, cases.length * 4);
  return cases.map((c, index) => {
    const rows = values.slice(index * 4, index * 4 + 4); assert.deepEqual(rows.map(r => r.call), COLLISION_CALLS);
    assert.ok(rows.every(r => Number.isInteger(r.r0) && r.r0 >= 0 && r.r0 <= 0xffffffff));
    const [x, y, w, h] = rows.map(r => r.r0 | 0), native = { x, y, w, h };
    // Native checkCollision rejects ZERO target extents, not every negative
    // extent. Negative values must survive; a -1 box can still intersect the
    // cursor rectangle. Never label all negative rectangles noninteractive.
    // A signed model extent is likewise not empty: only an exactly-zero
    // extent (or a legacy null model) counts as model-empty.
    const nativeZero = w === 0 || h === 0, modelEmpty = !c.model || c.model.w === 0 || c.model.h === 0;
    const equal = nativeZero && modelEmpty || !nativeZero && !modelEmpty && ['x', 'y', 'w', 'h'].every(k => native[k] === c.model[k]);
    const kind = equal ? null : (w < 0 || h < 0) && c.model && ['w', 'h'].every(k => native[k] === signedByte(c.model[k])) ? 'signed-extent'
      : nativeZero && c.model_mode === 'missing-frame-fallback' ? 'known-empty-frame-fallback'
      : nativeZero && c.collision_records?.length && c.collision_records.every(d => !d.collisionA?.present) && c.collision_records.some(d => d.collisionB?.present) ? 'secondary-only-collision' : 'unclassified';
    return { ...c, native, native_zero_extent: nativeZero, model_empty: modelEmpty, equal, difference_kind: kind };
  });
}
export function collisionChunks(cases, ids, chunkMaps = 8) {
  assert.ok(Number.isInteger(chunkMaps) && chunkMaps >= 1 && chunkMaps <= 12);
  assert.ok(ids.length && new Set(ids).size === ids.length);
  const chunks = [];
  for (let at = 0; at < ids.length; at += chunkMaps) {
    const maps = ids.slice(at, at + chunkMaps), rows = cases.filter(c => maps.includes(c.map));
    // Maps without sprite placements are still part of the source census but
    // do not need a loader-only CPU job to prove an absent collision case.
    if (rows.length) chunks.push({ maps, cases: rows });
  }
  assert.equal(chunks.reduce((n, c) => n + c.cases.length, 0), cases.length);
  return chunks;
}
export async function earnedHitProbes(root, m, corpus, geometry, endingIds = [1, ...Array.from({ length: 18 }, (_, i) => i).filter(i => i !== 1)]) {
  const { plans, prefix, inputs } = await readEndingPlans(root), routes = [], probes = [], seen = new Set(), reached = new Map(), probed = new Set();
  const candidates = geometry.filter(g => g.equal === false), key = g => `${g.map}/${g.index}/${g.motion}`;
  assert.ok(candidates.length && endingIds.length && new Set(endingIds).size === endingIds.length);
  const { CURSOR_COLLISION: col } = await import(pathToFileURL(resolve(root, 'src/packs/rop1/domain/cursor-geometry.js')).href);
  for (const id of endingIds) {
    assert.ok(plans.has(id));
    const r = replayEnding(m, corpus, id, plans.get(id), prefix, { onBeforeAction(s, source) {
      if (!candidates.some(g => g.map === s.mapId && !probed.has(key(g)))) return;
      const snap = s.snapshot(); if (!m.actions.isRoomIdle(snap) || snap.cursorVisible === false || s.game.cursorVisible === false) return;
      const map = s.mapsById.get(s.mapId), layout = m.actions.resolveSceneLayout(map, snap);
      const live = candidates.filter(g => {
        if (g.map !== s.mapId || probed.has(key(g))) return false;
        const p = layout.sprites[g.index], authored = map.sprites[g.index];
        return p.visible && p.seq === g.motion && p.x === authored.x && p.y === authored.y;
      });
      if (!live.length) return;
      for (const g of live) if (!reached.has(key(g))) reached.set(key(g), { key: key(g), source });
      const stateKey = JSON.stringify([s.mapId, layout, snap.edgeMap, snap.viewport.dims, live.map(key)]);
      if (seen.has(stateKey)) return; seen.add(stateKey);
      for (let x = 4; x <= snap.viewport.dims.w - 10; x += 5) for (let y = 4; y <= snap.viewport.dims.h - 10; y += 5) {
        const world = { x, y }, hit = m.actions.hitTest(world, snap, map, m.sprites);
        const g = hit?.kind === 'sprite' && live.find(g => g.index === hit.index);
        if (!g || m.actions.eligibleRoomEdge({ ...snap, cursor: { ...snap.cursor, x, y } })) continue;
        const native = g.native; assert.ok(native);
        probes.push({ source, map: g.map, index: g.index, motion: g.motion, world, model_hit: hit, original_rectangle: native,
          args: [x + col.dx, y + col.dy, col.w, col.h, native.x, native.y, native.w, native.h] });
        probed.add(key(g));
      }
    } });
    assert.equal(r.review, null, `Earned input route ${id} must complete`);
    routes.push({ ending: id, actions: r.rows.length });
  }
  assert.ok(probes.length); assert.ok([...inputs].every(([p, h]) => sha(readFileSync(resolve(root, p))) === h));
  return { probes, input_sha256: Object.fromEntries(inputs), routes, baseline_actions: routes.reduce((n, r) => n + r.actions, 0),
    reached_visible_cases: [...reached.values()], probed_cases: [...probed],
    unprobed_cases: candidates.filter(g => !probed.has(key(g))).map(g => ({ key: key(g), reason: reached.has(key(g)) ? 'No sampled selected point in earned visible states' : 'No earned idle visible state with authored position in these plans' })) };
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
const runnerDigest = () => sha(Buffer.from(JSON.stringify(readdirSync(HERE, { withFileTypes: true }).filter(e => e.isFile() && /\.(mjs|js|py)$/.test(e.name)).map(e => e.name).sort().map(p => [p, sha(readFileSync(resolve(HERE, p)))]))));
async function main() {
  let root = process.cwd(), output, ids, hitProbes = false; const flags = new Set(), args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) { const k = args[i]; assert.ok(['--root', '--output', '--ids', '--earned-hit-probes'].includes(k) && !flags.has(k)); flags.add(k);
    if (k === '--earned-hit-probes') { hitProbes = true; continue; } assert.ok(args[i + 1] && !args[i + 1].startsWith('--'));
    const value = args[++i]; if (k === '--root') root = resolve(value); else if (k === '--output') output = resolve(value); else { assert.match(value, /^\d+(,\d+)*$/); ids = value.split(',').map(Number); } }
  assert.ok(output && !existsSync(output)); const start = performance.now(), before = fingerprint(root), runner = runnerDigest();
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m); ids ??= m.mapsJson.maps.map(m => m.id);
  assert.ok(ids.length && new Set(ids).size === ids.length); const cases = collisionCases(m, corpus, ids);
  const chunks = collisionChunks(cases, ids), nativeJobs = Array(chunks.length), compared = Array(chunks.length), errors = []; let next = 0;
  await Promise.all([0, 1].map(async () => { while (next < chunks.length) {
    const index = next++, chunk = chunks[index], file = `${output}.native-${index}.json`;
    try {
      const native = await runCpuJob(root, collisionCommands(chunk.cases), file);
      compared[index] = compareCollisions(chunk.cases, native);
      nativeJobs[index] = { path: file, sha256: sha(readFileSync(file)), guest_sha256: native.guest_sha256, runtime: native.runtime_before,
        status: native.status, maps: chunk.maps, cases: chunk.cases.length };
      console.log(JSON.stringify({ phase: 'native-chunk', index, cases: chunk.cases.length, differences: compared[index].filter(r => !r.equal).length }));
    } catch (error) {
      compared[index] = []; errors.push({ index, maps: chunk.maps, error: error.message });
      nativeJobs[index] = { path: file, sha256: existsSync(file) ? sha(readFileSync(file)) : null, status: 'INCOMPLETE', maps: chunk.maps, cases: chunk.cases.length };
    }
  } }));
  const rows = compared.flat();
  let probes = null;
  if (hitProbes && !errors.length && rows.some(r => !r.equal)) {
    try {
    const plan = await earnedHitProbes(root, m, corpus, rows), probeFile = `${output}.probes.native.json`;
    const data = await runCpuJob(root, plan.probes.map(p => ({ call: 'checkCollision', args: p.args })), probeFile);
    const values = data.observations.filter(o => o.call === 'checkCollision'); assert.equal(values.length, plan.probes.length);
    const probeRows = plan.probes.map((p, i) => { assert.ok(values[i].r0 === 0 || values[i].r0 === 1); return { ...p, original_accepts_object: values[i].r0 === 1 }; });
    probes = { ...plan, probes: probeRows, native_job: { path: probeFile, sha256: sha(readFileSync(probeFile)), guest_sha256: data.guest_sha256 },
      summary: { points: probeRows.length, selected_by_model_but_rejected_by_original_object: probeRows.filter(p => !p.original_accepts_object).length } };
    } catch (error) { errors.push({ phase: 'earned-hit-probes', error: error.message }); }
  }
  const after = fingerprint(root), runnerAfter = runnerDigest(), sealed = before.fingerprint === after.fingerprint && runner === runnerAfter && !errors.length && rows.length === cases.length;
  const differences = rows.filter(r => !r.equal), result = { schema_version: 1, pack: 1, audit_kind: 'original-arm-authored-object-collision', full_pack_parity: 'NOT_PROVEN',
    status: !sealed ? 'INCOMPLETE' : differences.length ? 'DIFFERENCES_FOUND' : 'DECLARED_COLLISION_DOMAIN_MATCHED',
    source_before: before, source_after: after, runner_sha256_before: runner, runner_sha256_after: runnerAfter, original_map_digest: corpus.raw_map_digest,
    native_jobs: nativeJobs, errors, rows, differences, earned_hit_probes: probes,
    summary: { maps: ids.length, objects: new Set(cases.map(c => `${c.map}/${c.index}`)).size, planned_comparisons: cases.length,
      native_jobs: chunks.length, failed_jobs: nativeJobs.filter(j => j.status !== 'CALLS_RETURNED').length, comparisons: rows.length, differences: differences.length },
    not_checked: ['Explicit original loader and motion inputs, not fresh native reachability', 'Map record positions, authored motions plus initial0 only; later dynamic position/visibility and all OS inputs are separate',
      'Zero native extents and empty model shapes count noninteractive equivalence, not equality of unused X/Y coordinates',
      'Native-contact rows use the scanNativeContactSprites rectangle; they do not prove the separate generic hitTest/spriteCollisionRect union path',
      'Earned-hit lane compares original object collision against actual model target selection, not full native priority/OS dispatch'], duration_ms: Math.round(performance.now() - start) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); console.log(JSON.stringify({ output, status: result.status, summary: result.summary, differences: differences.slice(0, 8), duration_ms: result.duration_ms }));
  process.exitCode = !sealed ? 2 : differences.length ? 1 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
