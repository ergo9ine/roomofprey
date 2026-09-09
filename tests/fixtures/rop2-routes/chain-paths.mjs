/** Tracked route-chain data locations (GEN-FREEZERS ONLY; no VM here).
 *
 * The route generator used to live solely in the GITIGNORED
 * `.analysis/rop2/routes/`; the tracked copy in this directory resolves every
 * non-tracked input (maps/manifest/spec) through the same first-existing
 * convention `tests/rop2-checkpoint.test.js` already uses, so a regeneration
 * either runs from staged pack data or fails LOUDLY with staging
 * instructions — never silently skips.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');

const pick = (label, candidates) => {
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error(
    `rop2-routes chain: no ${label} found (looked at ${candidates.map((c) => path.relative(ROOT, c)).join(', ')}). `
    + 'Stage the pack first: node scripts/stage-rop2-pack.mjs (writes public/assets2/), '
    + 'or keep the .analysis/rop2 working area from the extraction pipeline (see README.md).');
};

/** maps.json: staged runtime pack first, then the analysis working copy. */
export const MAPS_FILE = pick('maps.json', [
  path.join(ROOT, 'public', 'assets2', 'maps.json'),
  path.join(ROOT, '.analysis', 'rop2', 'assets', 'maps.json'),
  path.join(HERE, 'maps.json'),
]);

/** RoP2 manifest (room-core image dims fallback; optional). */
export const MANIFEST_FILE = path.join(ROOT, '.analysis', 'rop2', 'assets', 'manifest.json');

/** Pre-extracted mt/IMG_M_* dims table next to the original harness (or vendored here). */
export const ROOM_DIMS_FILE = pick('room-dims.json', [
  path.join(HERE, 'room-dims.json'),
  path.join(ROOT, '.analysis', 'rop2', 'routes', 'room-dims.json'),
]);

/** content.json (recipes/items/disasm rows): staged pack only. */
export const CONTENT_FILE = pick('content.json', [
  path.join(ROOT, 'public', 'assets2', 'content.json'),
  path.join(ROOT, '.analysis', 'rop2', 'spec-content', 'content.json'),
]);

/** Per-ending spec metadata (title/sites/bankBit), vendored trimmed copy. */
export const ENDINGS_META_FILE = path.join(HERE, 'endings-meta.json');

/** Beam walk cache for `--derive` mode (optional; absent = unguided search). */
export const WALK_CACHE_FILE = path.join(ROOT, '.analysis', 'rop2', 'routes', 'walk-cache.json');
