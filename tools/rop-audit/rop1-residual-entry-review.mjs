#!/usr/bin/env node
// Conservative authored event-source census, not a native full-reachability
// proof. All branches/sources are admitted even when guards may reject them.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { sha } from './rop1-cpu-render-harness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export function authoredEventSources(map, corpus) {
  const sources = [{ event: 0, kind: 'map-entry' }, { event: 1, kind: 'status-recheck' }, { event: 11, kind: 'timer-expiry' }];
  for (const kind of ['sprites', 'doors']) for (const [index, object] of map[kind].entries()) {
    if (object.eventId !== null && object.eventId !== undefined) sources.push({ event: object.eventId, kind, index });
  }
  for (const site of corpus.conditions.filter(s => s.map === map.id)) {
    if (site.code === 0) {
      assert.ok(site.operands[0] <= 3, 'Out-of-bank edge writes need a separate native-memory review');
      const event = site.operands[1] << 24 >> 24;
      if (event >= 0) sources.push({ event, kind: 'edge-assignment', site });
    } else if (site.code === 3) sources.push({ event: site.operands[6], kind: 'zone-assignment', site });
  }
  for (const site of corpus.sites.filter(s => s.map === map.id && s.opcode === 20)) {
    const event = site.operands[0] << 24 >> 24;
    if (event >= 0) sources.push({ event, kind: 'event-replacement', site });
  }
  assert.ok(sources.every(s => Number.isInteger(s.event) && s.event >= 0 && s.event <= 255));
  return sources;
}
export function conditionFunctionReferences(m, map) {
  const refs = [];
  for (const chunk of map.conditions.chunks) {
    const walk = (nodes, path) => { for (const node of nodes) {
      if (node.kind === 'func') refs.push({ condition: chunk.id, function: node.id, offset: node.offset, branch_path: path });
      else if (node.kind === 'branch') node.branches.forEach((b, index) => walk(b, [...path, index]));
      else assert.equal(node.kind, 'cond');
    } };
    walk(m.script.parseConditionChunk(Buffer.from(chunk.hex, 'hex'), map.functions.chunks.length), []);
  }
  return refs;
}
export function residualEntries(m, corpus, missing) {
  const valid = new Set(corpus.sites.map(s => JSON.stringify(s))), unique = new Set(missing.map(s => JSON.stringify(s)));
  assert.ok(missing.length && missing.length === unique.size && [...unique].every(s => valid.has(s)), 'Original unique residual sites required');
  const groups = new Map();
  for (const site of missing) { const key = `${site.map}/${site.chunk}`; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(site); }
  return [...groups.values()].map(sites => {
    const { map: id, chunk } = sites[0], map = m.mapsJson.maps.find(m => m.id === id); assert.ok(map);
    const sources = authoredEventSources(map, corpus), refs = conditionFunctionReferences(m, map).filter(r => r.function === chunk);
    const incoming = refs.flatMap(ref => sources.filter(s => s.event === ref.condition).map(source => ({ ref, source })));
    return { map: id, function: chunk, sites, condition_references: refs, authored_event_sources: sources, incoming,
      classification: incoming.length ? 'AUTHORED_ENTRY_EXISTS_REACHABILITY_OPEN' : 'NO_AUTHORED_ENTRY_IN_REVIEWED_DISPATCH_DOMAIN' };
  });
}
export function nativeDispatchContract(bytes) {
  const native = readReviewedNative(bytes), word = address => native.read(address, 4).readUInt32LE();
  for (const [address, value] of [[0x397cc, 0xe3a01000], [0x39410, 0xe3a00001], [0x3d640, 0xe3a0100b], [0x394f4, 0xe3a00001]]) assert.equal(word(address), value);
  const expected = new Map([[0x3943c, [0x394d0, 0x394f8, 0x395c4, 0x397d0, 0x3d64c]],
    [0x392a8, [0x39420, 0x39464]], [0x390b4, [0x39250, 0x39344]], [0x394e8, [0x30a20]], [0x354ac, [0x398d4]]]);
  const refs = new Map([...expected.keys()].map(k => [k, []]));
  const phoff = bytes.readUInt32LE(28), stride = bytes.readUInt16LE(42);
  for (let i = 0; i < bytes.readUInt16LE(44); i++) {
    const at = phoff + i * stride;
    if (bytes.readUInt32LE(at) !== 1 || !(bytes.readUInt32LE(at + 24) & 1)) continue;
    const off = bytes.readUInt32LE(at + 4), va = bytes.readUInt32LE(at + 8), size = bytes.readUInt32LE(at + 16);
    for (let p = 0; p + 4 <= size; p += 4) {
      const w = bytes.readUInt32LE(off + p); if ((w >>> 25 & 7) !== 5) continue;
      const target = va + p + 8 + ((w & 0xffffff) << 8 >> 6) + (w >>> 28 === 15 ? (w >>> 24 & 1) * 2 : 0);
      if (refs.has(target)) refs.get(target).push(va + p);
    }
  }
  for (const [target, addresses] of refs) assert.deepEqual(addresses, expected.get(target), `Reviewed direct callers of ${target.toString(16)}`);
  return { guest_sha256: native.sha256, direct_arm_callers: [...refs].map(([target, addresses]) => ({ target, addresses })),
    spans: [[0x354ac, 48], [0x390b4, 0xec], [0x392a8, 0x170], [0x3943c, 0x19c], [0x397c4, 0x50], [0x398c0, 32], [0x3d63c, 20], [0x309e4, 64]]
      .map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })),
    limits: ['Direct ARM caller census is not a proof against every computed/indirect external entry or malformed native memory',
      'No authored source is a bounded graph conclusion, not execution credit or whole-program unreachability certification'] };
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
const runnerDigest = () => sha(JSON.stringify(readdirSync(HERE, { withFileTypes: true }).filter(e => e.isFile() && /\.(mjs|js|py)$/.test(e.name)).map(e => e.name).sort().map(p => [p, sha(readFileSync(resolve(HERE, p)))])));
async function main() {
  let root = process.cwd(), output, baseline; const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) { const k = args[i]; assert.ok(['--root', '--output', '--baseline'].includes(k) && !flags.has(k) && args[i + 1] && !args[i + 1].startsWith('--')); flags.add(k);
    const value = resolve(args[++i]); if (k === '--root') root = value; else if (k === '--output') output = value; else baseline = value; }
  assert.ok(output && baseline && !existsSync(output)); const before = fingerprint(root), runner = runnerDigest(), start = performance.now(), baseBytes = readFileSync(baseline), base = JSON.parse(baseBytes);
  assert.equal(base.source_fingerprint, before.fingerprint); assert.equal(base.full_pack_parity, 'NOT_PROVEN');
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m); assert.equal(corpus.raw_map_digest, base.original_map_digest);
  assert.equal(base.summary.remaining_unexecuted, base.unexecuted_sites.length);
  const contract = nativeDispatchContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))), rows = residualEntries(m, corpus, base.unexecuted_sites);
  const after = fingerprint(root), runnerAfter = runnerDigest(), sealed = before.fingerprint === after.fingerprint && runner === runnerAfter && sha(baseBytes) === sha(readFileSync(baseline));
  const noSource = rows.filter(r => !r.incoming.length), result = { schema_version: 1, pack: 1, audit_kind: 'original-authored-residual-entry-census', full_pack_parity: 'NOT_PROVEN',
    status: sealed ? 'DECLARED_ENTRY_GRAPH_REVIEWED' : 'INCOMPLETE', source_before: before, source_after: after, runner_sha256_before: runner, runner_sha256_after: runnerAfter,
    baseline: { path: baseline, sha256: sha(baseBytes) }, original_map_digest: corpus.raw_map_digest, native_contract: contract, rows,
    summary: { unexecuted_sites: base.unexecuted_sites.length, functions: rows.length, no_authored_entry_functions: noSource.length,
      no_authored_entry_sites: noSource.reduce((n, r) => n + r.sites.length, 0), execution_credit: 0 }, duration_ms: Math.round(performance.now() - start),
    not_checked: ['All authored source assignments and condition branches are admitted, including normally disabled ones; source presence does not prove reachability',
      'Does not remove unexecuted sites from coverage, classify all remaining branches dead, or certify full native/OS behavior'] };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); console.log(JSON.stringify({ output, status: result.status, summary: result.summary })); process.exitCode = sealed ? 0 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
