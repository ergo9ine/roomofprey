// Regen tests/fixtures/rop5-vm/coverage.json — per-opcode corpus counts plus
// the session's dispatch status for each op (second transcription of the
// unimplemented list; the sweep fails on any disagreement).
// Usage: node tests/fixtures/rop5-vm/regen-coverage.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const corpus = JSON.parse(fs.readFileSync(
  path.join(root, 'tests/fixtures/rop5-script/corpus.json'), 'utf8',
));
const hist = {};
for (const ch of corpus.perChunk) {
  for (const [k, v] of Object.entries(ch.hist)) hist[k] = (hist[k] ?? 0) + v;
}
// Round N (P5-N): chapter-1 reachable parks implemented (140-143/145 QTE,
// 150/152 inquiry, 158-160 subs, 163 insight, 236/238 goal, 255/256
// retry/timeup); see .analysis/rop5/audit/N-vm2.md.
// Round BA (P5-BA): 155 SetClue (clue-ramp park @0x110392 -> @0x17fb78) and
// 196 StartStaff (sync install @0x14992c, no thread poll) dispatched.
const REFUSED = new Set([
  18, 19, 23, 24, 25, 28, 29, 30, 31, 32, 33, 34, 40, 41, 43, 44,
  45, 46, 51, 52, 53, 54, 55, 56, 57, 61,
  // [p5-S04] P5-C05 RELEASED 156/161/162/164: GetClue @0x1122e6 ->
  // @0x17fb38, AddSubsDamage @0x112420 -> @0x140e0c, EndSubs @0x11244c ->
  // @0x149b5c, ContinueInsight @0x1124f0 -> @0x148de0.
  // 247 released [p5-CA]: the flashlight dispatch is implemented (case
  // @0x113728 -> ActivateFlashLight @0x117818, poll @0x110478 -> @0x117355).
  // 239-245 released [p5-S01] P5-C06: minigame launch cases @0x113580 /
  // @0x11361e / @0x113676 + tbh polls @0x11044e-72, all proven.
  259,
]);
const ops = {};
for (let op = 0; op <= 259; op++) {
  ops[op] = { count: hist[op] ?? 0, status: REFUSED.has(op) ? 'refused' : 'implemented' };
}
fs.writeFileSync(
  path.join(here, 'coverage.json'),
  `${JSON.stringify({ meta: { corpus: 'tests/fixtures/rop5-script/corpus.json' }, ops }, null, 1)}\n`,
);
const refusedHit = Object.entries(ops)
  .filter(([op, e]) => e.status === 'refused' && e.count > 0)
  .map(([op]) => op);
console.log(`wrote coverage.json; refused-with-count: ${refusedHit.join(',')}`);
