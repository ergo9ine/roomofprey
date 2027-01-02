/**
 * Shared VM-source fingerprint helper for Pack 2 & Pack 3 route chains (E2 G2 / E4 S2).
 *
 * Hashes `src/platform/event-vm/vm-core.js` + every `.js` file under the pack's
 * own domain + application directories (`src/packs/rop{2,3}/{domain,application}/`),
 * permanently isolating Pack 2 and Pack 3 golden route stamps from Pack 1's `src/packs/rop1/application/vm.js`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..', '..');

export const VM_CORE_FILE = 'src/platform/event-vm/vm-core.js';

export const PACK_VM_CONFIGS = Object.freeze({
  rop2: Object.freeze({
    packDirs: Object.freeze(['src/packs/rop2/domain', 'src/packs/rop2/application']),
    regenCmd: 'npm run rop2:regen',
  }),
  rop3: Object.freeze({
    packDirs: Object.freeze(['src/packs/rop3/domain', 'src/packs/rop3/application']),
    regenCmd: 'npm run rop3:regen',
  }),
});

function resolvePackConfig(pack) {
  const cfg = PACK_VM_CONFIGS[pack];
  if (!cfg) {
    throw new RangeError(`vm-hash: unsupported pack '${String(pack)}' (expected ${Object.keys(PACK_VM_CONFIGS).join(' | ')})`);
  }
  return cfg;
}

/** Deterministic, sorted repo-relative paths of the hashed VM source set for `pack`. */
export function vmSourceFiles(pack, root = ROOT) {
  const { packDirs } = resolvePackConfig(pack);
  const files = [VM_CORE_FILE];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${ent.name}`;
      if (ent.isDirectory()) walk(rel);
      else if (ent.name.endsWith('.js')) files.push(rel);
    }
  };
  for (const packDir of packDirs) walk(packDir);
  return files.sort();
}

/** sha256 over `path\0<bytes>\0` for every file in `vmSourceFiles(pack, root)`. */
export function vmHash(pack, root = ROOT) {
  const h = createHash('sha256');
  for (const rel of vmSourceFiles(pack, root)) {
    h.update(rel);
    h.update('\0');
    h.update(fs.readFileSync(path.join(root, rel)));
    h.update('\0');
  }
  return h.digest('hex');
}

/** Render the header stamp line written into generated embeds (comment-safe). */
export function vmHeaderLine(pack, hash) {
  const { packDirs, regenCmd } = resolvePackConfig(pack);
  return ` * vm-hash: ${hash}  (sha256 over ${VM_CORE_FILE} + every .js under ${packDirs.join(', ')}; refresh with: ${regenCmd})`;
}
