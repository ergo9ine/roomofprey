/** One-command regeneration of the RoP2 route chain + embeds (npm run rop2:regen).
 *
 * Default fast path (seconds): rebuild the two generated browser/QA embeds
 *   tests/headless/rop2-ending-routes-data.mjs   (batch-1, 6 routes)
 *   tests/headless/rop2-fast-routes-data.mjs     (all 30, savepoint envelopes)
 * from the TRACKED frozen routes in this directory, re-derive the
 * VM-independent invariant fixture (extract-invariants.mjs), and write
 * vm-stamp.json + the `vm-hash:` header line in both embeds from the CURRENT
 * VM sources. Any diff this produces is reviewable per README.md.
 *
 * `--derive` additionally reruns the full beam search (derive.mjs, minutes)
 * and re-freezes ending-N.json from derived.json — only needed after a
 * deliberate VM-semantics change that invalidates routes themselves.
 *
 * Requires staged pack data (public/assets2/ — npm run build deps; see
 * scripts/stage-rop2-pack.mjs); it FAILS loudly, never skips, when absent.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { vmHash, vmSourceFiles } from '../lib/vm-hash.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const run = (script) => {
  const r = spawnSync(process.execPath, [path.join(HERE, script)], { stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`rop2:regen: ${script} failed (exit ${r.status}) — nothing was stamped`);
    process.exit(r.status ?? 1);
  }
};

if (process.argv.includes('--derive')) {
  run('derive.mjs');
  run('freeze.mjs');
}

const missing = [];
for (let id = 0; id < 30; id += 1) {
  if (!fs.existsSync(path.join(HERE, `ending-${id}.json`))) missing.push(id);
}
if (missing.length) {
  console.error(`rop2:regen: frozen routes missing for endings ${missing.join(',')}. `
    + 'Run with --derive (full beam search) or restore them from git.');
  process.exit(1);
}

run('gen-browser-data.mjs');
run('gen-fast-data.mjs');
run('gen-text-oracle.mjs');
// extract-invariants.mjs skips RECORDED-NOT-DERIVED fixtures itself (they carry
// `status: 'NOT-DERIVED'` and no `site`, so extractOne cannot consume them) and
// throws loudly if such a fixture ever grows a route again. This step used to
// rename those files aside and restore them by sha256 around the call; that
// worked, but a rename-and-restore dance around a generator is a failure mode
// nobody needs when the generator can just filter its own input.
run('extract-invariants.mjs');

// Keep the in-place .analysis working area (scratch harness + the not-yet
// re-pointed fast lock in tests/rop2-fast-routes-data.test.js) byte-identical
// to the tracked frozen routes whenever that scratch dir exists.
const scratch = path.resolve(HERE, '..', '..', '..', '.analysis', 'rop2', 'routes');
if (fs.existsSync(path.join(scratch, 'freeze.mjs'))) {
  for (const f of fs.readdirSync(HERE)) {
    if (/^ending-\d+\.json$/.test(f) || /^replay-ending-\d+\.mjs$/.test(f)) {
      fs.copyFileSync(path.join(HERE, f), path.join(scratch, f));
    }
  }
  console.log('mirrored frozen routes + replays into the .analysis working area');
}

const hash = vmHash('rop2');
fs.writeFileSync(path.join(HERE, 'vm-stamp.json'), JSON.stringify({
  note: 'sha256 fingerprint of the VM source set that produced every replay oracle in this directory. tests/rop2-routes-freshness.test.js fails when the sources drift without `npm run rop2:regen`.',
  hash,
  files: vmSourceFiles('rop2'),
}, null, 1) + '\n');
console.log(`stamped vm-hash ${hash.slice(0, 16)}… into vm-stamp.json + both embed headers`);
console.log('review the diff per tests/fixtures/rop2-routes/README.md, then run: node --test tests/*.test.js');
