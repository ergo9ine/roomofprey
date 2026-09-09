#!/usr/bin/env node
// Original owner process, not a counter-offset fixture: normal C0 execution
// before/after each MainFrame_Render (EventMgr_tickEvent lives there).
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { entryCommands, makeSoftwareRoom } from './rop1-scene-cpu-audit.mjs';
import { runCpuJob, verifyCpuRuntime, currentCpuRuntimeEvidence, sha } from './rop1-cpu-render-harness.mjs';
import { verifyNativeCommands } from './rop1-mini-action-pixel-audit.mjs';

export function mapEffectPhaseCommands(ids = [8, 9, 13], frameCount = 12) {
  const state = () => [{ call: 'Map_isEffOn' }, { read: { symbol: '_mapTitleFrame', size: 1 } }];
  return entryCommands(ids, frameCount).flatMap(c => c.call === 'MainFrame_Render' ? [...state(), c, ...state()] : [c]);
}
export async function compareMapEffectPhase(root, native, ids = [8, 9, 13], frameCount = 12) {
  verifyNativeCommands(native, mapEffectPhaseCommands(ids, frameCount)); verifyCpuRuntime(native);
  assert.equal(native.apk_sha256, sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))));
  assert.equal(native.guest_sha256, sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))));
  const h = await makeSoftwareRoom(root), rows = []; delete h.session.evaluateAndQueue; delete h.session.pump;
  try {
    let reads = [], active = [], prior = null;
    for (const observation of native.observations) {
      if (observation.call === 'Map_isEffOn') active.push(observation.r0 !== 0);
      if (observation.read?.symbol === '_mapTitleFrame') reads.push(Buffer.from(observation.hex, 'hex').readInt8());
      if (!observation.frame) continue;
      const [, rawId, rawFrame] = /^entry-(\d+)-(\d+)$/.exec(observation.frame), id = Number(rawId), frame = Number(rawFrame);
      assert.equal(reads.length, 2); assert.equal(active.length, 2);
      if (id !== prior) { h.session.enterMap(id); prior = id; }
      h.session.tick(); h.session.didRender(); const snap = h.session.snapshot();
      const web = { active: snap.mapEffect !== null, title: snap.titleCounter ?? -1 };
      const original = { active: active[1], title: reads[1] };
      rows.push({ map: id, frame, original_before: { active: active[0], title: reads[0] }, original, web,
        web_wait: snap.wait, web_counter: snap.mapEffect?.counter ?? null,
        equal: original.active === web.active && original.title === web.title });
      reads = []; active = [];
    }
    assert.equal(rows.length, ids.length * frameCount); return rows;
  } finally { h.env.restore(); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2); assert.ok(args.length === 2 && args[0] === '--output');
  const output = resolve(args[1]); assert.ok(!existsSync(output));
  const root = process.cwd(), runtime = currentCpuRuntimeEvidence();
  const native = await runCpuJob(root, mapEffectPhaseCommands(), `${output}.native.json`);
  verifyCpuRuntime(native, runtime); const rows = await compareMapEffectPhase(root, native);
  const result = { status: 'DEVELOPMENT_OWNER_TRACE', full_pack_parity: 'NOT_PROVEN', native_artifact: { path: `${output}.native.json`, sha256: sha(readFileSync(`${output}.native.json`)) },
    summary: { frames: rows.length, equal: rows.filter(r => r.equal).length }, rows };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); console.log(JSON.stringify({ output, summary: result.summary }));
}
