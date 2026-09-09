/**
 * Regenerate tests/fixtures/rop6-solve/segment-serial12-ep1.json — the joined
 * DSL plan of the serial-12 segment prefix (row 26 = map 23 -> map 33, past the
 * map-30 cutscene terminus via the FALSE-arm epi-1 hub entry).
 *
 *   node tests/fixtures/rop6-solve/regen-serial12-ep1.mjs [--check]
 *
 * `--check` compares against the committed file and exits 1 on drift. The
 * search is deterministic (LCG rng, monotonic clock, evals caps), so the
 * table and plan bytes reproduce exactly. Slow (~10 min): the unit test
 * replays the frozen file with the reference executor instead (no search).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { planSegment, loadStoryFacts, getSolveEnv, startFromRow } from '../../../scripts/rop6-solve.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'segment-serial12-ep1.json');

const env = await getSolveEnv();
const facts = loadStoryFacts(env);
const seg = await planSegment({ env, facts, startState: startFromRow(env, 26), startCursor: facts.spineCursorOfRow(26, 23), budget: { ms: 1800000, evals: 10000 }, maxMaps: 8 });
const upto = seg.chain.findIndex((c) => c.res.toMap === 33);
if (upto < 0) throw new Error('regen: segment run did not reach map 33');
const maps = seg.chain.slice(0, upto + 1);
const steps = [];
for (const m of maps) steps.push(...m.res.plan.steps, ...m.res.plan.arrival);
const out = {
  _: 'FROZEN (J3): serial-12 segment prefix row 26 (map 23) -> map 33 past the map-30 cutscene terminus via the FALSE-arm epi-1 hub entry. Joined plan executes on ONE exact session from the row-26 start (executePlan). Regen: node tests/fixtures/rop6-solve/regen-serial12-ep1.mjs [--check].',
  startRow: 26,
  stopped: seg.stopped,
  maps: maps.map((m) => ({ map: m.map, toMap: m.res.toMap, attempt: m.attempt, verified: m.res.verified, joinedVerified: m.res.joinedVerified, evals: m.res.stats.evals, macro: m.res.macro, end: m.res.plan.end })),
  plan: { dsl: '1.1', start: maps[0].res.plan.start, steps, end: maps[maps.length - 1].res.plan.end },
};
const text = `${JSON.stringify(out, null, 1)}\n`;
if (process.argv.includes('--check')) {
  const cur = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  const strip = (o) => JSON.parse(JSON.stringify(o));
  const a = strip(cur);
  const b = strip(JSON.parse(text));
  delete a._;
  delete b._;
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    console.error('regen-serial12-ep1: DRIFT from the frozen fixture');
    process.exit(1);
  }
  console.log('regen-serial12-ep1: matches the frozen fixture');
} else {
  fs.writeFileSync(OUT, text);
  console.log('regen-serial12-ep1: wrote', OUT, maps.length, 'maps,', steps.length, 'steps');
}
