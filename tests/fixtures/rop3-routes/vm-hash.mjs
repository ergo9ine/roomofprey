/** VM-source fingerprint for the RoP3 route chain (no VM execution).
 *
 * Mirrors tests/fixtures/rop2-routes/vm-hash.mjs. The 30-ending chain's
 * per-step oracles and terminal banks are all produced by replaying
 * `src/game/vm.js` + `src/game/rop3/**`, so ANY change to those sources
 * silently invalidates every replay-derived artifact. This module hashes the
 * exact source set (path + bytes) so `vm-stamp.json` can be written and
 * `tests/rop3-routes.test.js` can FAIL — not skip — when a VM edit lands
 * without `npm run rop3:regen`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..', '..');

/** Deterministic, sorted repo-relative paths of the hashed VM source set. */
export function vmSourceFiles(root = ROOT) {
  const files = ['src/game/vm.js'];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${ent.name}`;
      if (ent.isDirectory()) walk(rel);
      else if (ent.name.endsWith('.js')) files.push(rel);
    }
  };
  walk('src/game/rop3');
  return files.sort();
}

/** sha256 over `path\0<bytes>\0` for every file in the set. */
export function vmHash(root = ROOT) {
  const h = createHash('sha256');
  for (const rel of vmSourceFiles(root)) {
    h.update(rel);
    h.update('\0');
    h.update(fs.readFileSync(path.join(root, rel)));
    h.update('\0');
  }
  return h.digest('hex');
}

/** Header stamp line for any generated embed (kept comment-safe). */
export const vmHeaderLine = (hash) => ` * vm-hash: ${hash}  (sha256 over src/game/vm.js + every .js under src/game/rop3; refresh with: npm run rop3:regen)`;