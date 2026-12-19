/** Regenerate the DERIVED fields of the mobile-parity matrix fixture.
 *
 * P6-AX round 10: matrix.json was hand-maintained and its derived numbers
 * went stale (counts.pack6 froze at 17/16 while the lane grew 23 -> 24 ->
 * 25; counts.pack2/pack3/pack5 froze while their lanes grew; `surfaces`
 * missed the pack-6 `episode` cell the grid pins). This script recomputes
 * every derived field from the case registries + the curated cells, so a
 * lane that adds a case re-runs one command instead of hand-editing five
 * numbers:
 *
 *   node tests/fixtures/mobile-parity-matrix/regen.mjs --write
 *
 * CURATED (never touched): `matrix` (the per-cell `LABEL:rest` judgements),
 * `labelVocabulary`, `note`, `selectRowCitations`, `uncoveredGapIds`,
 * `faithfulnessFindings`. DERIVED (rewritten): `counts`, `labelCounts`,
 * `phoneProfileTotal`, `surfaces`, `assertedPassingCells`,
 * `registryHeadlines`, `generated`. `generated` is content-derived (no
 * date stamp), so regen output is IDEMPOTENT: re-running changes nothing,
 * and tests/mobile-parity-matrix.test.js asserts regen(fixture) deep-equals
 * the fixture on every derived field.
 *
 * Attribution rules (documented here, applied in regenMobileParityMatrix):
 * - pack1 = `rop1-` ids PLUS the two legacy unprefixed pack-1 phone cases
 *   (mobile-touch-first-room, mobile-softkey-menu-skip).
 * - pack2/pack3 = `rop2-`/`rop3-` ids in the tracked cases.mjs.
 * - pack4 = rop4-mobile.mjs + rop4-controls.mjs.
 * - pack5 = rop5-mobile.mjs (the six browser-live phone cases only; the
 *   thirteen pure-Node runtime-seam cases moved to
 *   tests/unit/rop5/rop5-mobile-seam.test.js and are not headless cases);
 *   pack6 = rop6-mobile.mjs.
 * - mobileTagged = carries the 'mobile' tag; phoneProfile = isMobile flag.
 * - phoneProfileTotal = the six phoneProfile counts summed.
 * - registryHeadlines = { tracked: cases.mjs length, total: the
 *   qa-long-budgets combined registry (tracked + pack-4-mobile + pack-5 +
 *   pack-6 — rop4-controls excluded, matching the budgets file),
 *   pack4Phone/pack6Phone: the lanes' isMobile counts }.
 * - surfaces = the pack-1 row's key order (the 11 canonical surfaces),
 *   then every extra surface key in first-seen pack-row order (pack 6's
 *   talent, qte, episode).
 * - labelCounts/assertedPassingCells = tallied from the cell labels in
 *   labelVocabulary order (pack.surface for the passing set).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cases } from '../../headless/cases.mjs';
import { cases as rop4MobileCases } from '../../headless/rop4-mobile.mjs';
import { cases as rop4ControlsCases } from '../../headless/rop4-controls.mjs';
import { cases as rop5MobileCases } from '../../headless/rop5-mobile.mjs';
import { cases as rop6MobileCases } from '../../headless/rop6-mobile.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const MATRIX_PATH = path.join(HERE, 'matrix.json');

const isTagged = (c) => (c.tags ?? []).includes('mobile');
const isPhone = (c) => Boolean(c.contextOptions?.isMobile);

export function regenMobileParityMatrix(prev) {
  const rop1 = cases.filter((c) => c.id.startsWith('rop1-'));
  const legacy = cases.filter((c) => !/^(rop\d+|probe)-/.test(c.id) && isTagged(c));
  const rop2 = cases.filter((c) => c.id.startsWith('rop2-'));
  const rop3 = cases.filter((c) => c.id.startsWith('rop3-'));
  const p1 = [...rop1, ...legacy];
  const count = (list) => ({
    mobileTagged: list.filter(isTagged).length,
    phoneProfile: list.filter(isPhone).length,
  });
  const c1 = count(p1);
  const c2 = count(rop2);
  const c3 = count(rop3);
  const c5 = count(rop5MobileCases);
  const c6 = count(rop6MobileCases);
  const c4phone = [...rop4MobileCases, ...rop4ControlsCases].filter(isPhone).length;
  const counts = {
    pack1: { ...c1 },
    pack2: { ...c2 },
    pack3: { ...c3 },
    pack4: {
      controls: rop4ControlsCases.length,
      mobile: rop4MobileCases.length,
      phoneProfile: c4phone,
    },
    pack5: { ...c5 },
    pack6: { ...c6 },
  };
  const phoneProfileTotal = c1.phoneProfile + c2.phoneProfile + c3.phoneProfile
    + c4phone + c5.phoneProfile + c6.phoneProfile;
  const labelCounts = {};
  for (const prefix of prev.labelVocabulary) {
    const label = prefix.endsWith(':') ? prefix.slice(0, -1) : prefix;
    let n = 0;
    for (const row of Object.values(prev.matrix)) {
      for (const cell of Object.values(row)) {
        if (cell.startsWith(prefix)) n += 1;
      }
    }
    labelCounts[label] = n;
  }
  const surfaces = [...Object.keys(prev.matrix.pack1)];
  const seen = new Set(surfaces);
  for (const row of Object.values(prev.matrix)) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        surfaces.push(key);
      }
    }
  }
  const assertedPassingCells = [];
  for (const [pack, row] of Object.entries(prev.matrix)) {
    for (const [surface, cell] of Object.entries(row)) {
      if (cell.startsWith('ASSERTED-PASSING:')) assertedPassingCells.push(`${pack}.${surface}`);
    }
  }
  const tracked = cases.length;
  const total = tracked + rop4MobileCases.length + rop5MobileCases.length + rop6MobileCases.length;
  return {
    ...prev,
    counts,
    labelCounts,
    phoneProfileTotal,
    surfaces,
    assertedPassingCells,
    registryHeadlines: {
      tracked,
      total,
      pack4Phone: rop4MobileCases.filter(isPhone).length,
      pack6Phone: c6.phoneProfile,
    },
    generated: `regen:tracked=${tracked}:p4=${rop4MobileCases.length}+${rop4ControlsCases.length}:p5=${rop5MobileCases.length}:p6=${rop6MobileCases.length}`,
  };
}

export function diffDerived(prev, next) {
  const out = [];
  for (const key of ['counts', 'labelCounts', 'phoneProfileTotal', 'surfaces', 'assertedPassingCells', 'registryHeadlines', 'generated']) {
    if (JSON.stringify(prev[key]) !== JSON.stringify(next[key])) out.push(key);
  }
  return out;
}

const cli = process.argv[1] && path.resolve(process.argv[1]) === path.join(HERE, 'regen.mjs');
if (cli) {
  const prev = JSON.parse(fs.readFileSync(MATRIX_PATH, 'utf8'));
  const next = regenMobileParityMatrix(prev);
  const changed = diffDerived(prev, next);
  if (process.argv.includes('--write')) {
    fs.writeFileSync(MATRIX_PATH, `${JSON.stringify(next, null, 2)}\n`);
    console.log(`regen: wrote ${MATRIX_PATH} (derived fields changed: ${changed.join(', ') || 'none'})`);
  } else {
    console.log(`derived fields that differ: ${changed.join(', ') || 'none (idempotent)'}`);
    if (process.argv.includes('--check') && changed.length > 0) process.exit(1);
  }
}
