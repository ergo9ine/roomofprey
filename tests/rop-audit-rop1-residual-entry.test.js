import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { authoredEventSources, nativeDispatchContract, residualEntries } from '../tools/rop-audit/rop1-residual-entry-review.mjs';
const root = resolve(import.meta.dirname, '..');
test('entry graph includes automatic, nested zone/edge and replacement sources; signed sentinel is not an event', () => {
  const map = { id: 1, sprites: [{ eventId: 3 }, { eventId: null }], doors: [{ eventId: 2 }] };
  const corpus = { conditions: [{ map: 1, code: 0, operands: [0, 10] }, { map: 1, code: 0, operands: [1, 255] }, { map: 1, code: 3, operands: [0, 0, 0, 0, 1, 1, 4] }], sites: [{ map: 1, opcode: 20, operands: [5] }, { map: 1, opcode: 20, operands: [255] }] };
  assert.deepEqual([...new Set(authoredEventSources(map, corpus).map(r => r.event))].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 10, 11]);
  corpus.conditions.push({ map: 1, code: 0, operands: [4, 10] }); assert.throws(() => authoredEventSources(map, corpus), /Out-of-bank/);
});
test('original direct callers retain automatic C1, timer C11 and inspect/edge/replacement paths', () => {
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')), r = nativeDispatchContract(bytes);
  assert.equal(r.direct_arm_callers.find(r => r.target === 0x3943c).addresses.length, 5);
  assert.deepEqual(r.direct_arm_callers.find(r => r.target === 0x392a8).addresses, [0x39420, 0x39464]);
  const bad = Buffer.from(bytes); bad[100] ^= 1; assert.throws(() => nativeDispatchContract(bad), /Unreviewed/);
});
test('30 residual sites have no authored source, never inflated into model execution credit', async () => {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), missing = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/rop1-continuation-unexecuted-sites.json'))).unexecuted_sites; // the docs evidence file was removed by e9ca16f61; same 52-site list pinned verbatim
  const rows = residualEntries(m, corpus, missing), absent = rows.filter(r => !r.incoming.length);
  assert.deepEqual(absent.map(r => [r.map, r.function, r.sites.length]), [[19, 28, 9], [22, 25, 21]]);
  assert.ok(rows.find(r => r.map === 29).incoming.some(r => r.source.kind === 'edge-assignment'));
  assert.throws(() => residualEntries(m, corpus, [])); assert.throws(() => residualEntries(m, corpus, [...missing, missing[0]]));
});
test('entry census CLI refuses duplicate, unknown, missing and existing output arguments', () => {
  const p = resolve(root, 'tools/rop-audit/rop1-residual-entry-review.mjs');
  for (const args of [['--output', p, '--baseline', p], ['--root'], ['--root', root, '--root', root], ['--bad']]) assert.equal(spawnSync(process.execPath, [p, ...args], { windowsHide: true }).status, 2);
});
