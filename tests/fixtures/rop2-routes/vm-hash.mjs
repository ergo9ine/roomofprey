/** VM-source fingerprint for the RoP2 route chain (no VM execution).
 *
 * The 30-ending gate's per-step oracles, savepoint checkpoints and terminal
 * banks are all produced by replaying `src/game/vm.js` + `src/game/rop2/**`,
 * so ANY change to those sources silently invalidates every replay-derived
 * artifact. This module hashes the exact source set (path + bytes) so the
 * stamp can be written into the generated headers and `tests/rop2-routes-freshness.test.js`
 * can FAIL — not skip — when a VM edit lands without `npm run rop2:regen`.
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
  walk('src/game/rop2');
  return files.sort();
}

/** sha256 over `path\0<hex bytes>\0` for every file in the set. */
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

/** Render the header stamp line written into every generated embed.
 *  Careful: no comment-closing byte pair may ever appear in this string —
 *  the line is interpolated straight into a block comment of each embed. */
export const vmHeaderLine = (hash) => ` * vm-hash: ${hash}  (sha256 over src/game/vm.js + every .js under src/game/rop2; refresh with: npm run rop2:regen)`;
