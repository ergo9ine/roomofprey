/** One-command regeneration of the RoP3 route chain (npm run rop3:regen).
 *
 * Default fast path (seconds): rebuild the TRACKED vendored metadata
 * `endings-meta.json` from the pack `content.json`, re-derive the
 * VM-INDEPENDENT static invariant fixture (`extract-invariants.mjs`), and
 * stamp `vm-stamp.json` from the CURRENT VM sources.
 *
 * `--derive` additionally reruns the goal-directed beam search + cold-replays
 * every route (`derive.mjs` + `freeze.mjs`), re-freezing `ending-N.json` — only
 * needed after a deliberate VM-semantics change that invalidates routes.
 *
 * Requires staged pack data (public/assets3/); it FAILS loudly, never skips.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { vmHash, vmSourceFiles } from '../lib/vm-hash.mjs';
import { CONTENT_FILE } from './chain-paths.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const run = (script, args = []) => {
  const r = spawnSync(process.execPath, [path.join(HERE, script), ...args], { stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`rop3:regen: ${script} failed (exit ${r.status}) — nothing was stamped`);
    process.exit(r.status ?? 1);
  }
};

if (process.argv.includes('--derive')) {
  run('derive.mjs');
  run('freeze.mjs');
}

// vendored per-ending metadata (id/section/title) from the pack content.json
const content = JSON.parse(fs.readFileSync(CONTENT_FILE, 'utf8'));
const endings = (content.endings ?? []).map((e) => ({ id: e.id, section: e.section, title: e.title }));
fs.writeFileSync(path.join(HERE, 'endings-meta.json'), JSON.stringify({
  note: 'vendored from public/assets3/content.json endings[] (id/section/title) — the d/DI_05 section column the op18/op95 cascade reads',
  endings,
}, null, 1) + '\n');

run('extract-invariants.mjs');

const hash = vmHash('rop3');
fs.writeFileSync(path.join(HERE, 'vm-stamp.json'), JSON.stringify({
  note: 'sha256 fingerprint of the VM source set that produced every replay-derived oracle in this directory. tests/rop3-routes.test.js fails when the sources drift without `npm run rop3:regen`.',
  hash,
  files: vmSourceFiles('rop3'),
}, null, 1) + '\n');
console.log(`stamped vm-hash ${hash.slice(0, 16)}… into vm-stamp.json`);
console.log('review the diff, then run: node --test tests/rop3-routes.test.js tests/rop3-ending-invariants.test.js');