/**
 * Regenerate (or --check) tests/fixtures/rop6-solve/story-facts.json — the compact, byte-derived facts the
 * story planner reads (ladder serial order, the New-Game spine, every band's ChangeMap exits with the subgoal
 * atoms of their guards, the items one band grants and another tests) — from the MC1 census record
 * `.analysis/rop6/audit/MC1-map-census.json` (not committed: `.analysis/` is ignored, so the planner and its
 * tests read this pinned extract). SV3: op208's pass char is read from the shipped script bytes (the census records
 * it as an event flag — `censusFacts`), so the staged pack (public/assets6) is read too.
 *
 *   node tests/fixtures/rop6-solve/regen-facts.mjs            write the fixture
 *   node tests/fixtures/rop6-solve/regen-facts.mjs --check    compare, exit 1 on a difference
 *   node tests/fixtures/rop6-solve/regen-facts.mjs --census <path>
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { censusFacts, getSolveEnv } from '../../../scripts/rop6-solve.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const argv = process.argv.slice(2);
const at = argv.indexOf('--census');
const censusPath = at >= 0 ? argv[at + 1] : path.join(ROOT, '.analysis', 'rop6', 'audit', 'MC1-map-census.json');
const out = path.join(HERE, 'story-facts.json');

const census = JSON.parse(fs.readFileSync(censusPath, 'utf8'));
const text = `${JSON.stringify(censusFacts(await getSolveEnv(), census))}\n`;
if (argv.includes('--check')) {
  const have = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
  if (have !== text) { console.error('story-facts.json differs from the census extract (run regen-facts.mjs)'); process.exit(1); }
  console.log('story-facts.json matches');
} else {
  fs.writeFileSync(out, text);
  console.log(`wrote ${path.relative(ROOT, out)} (${text.length} bytes)`);
}
