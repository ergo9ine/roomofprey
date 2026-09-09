/** Tracked RoP3 route-chain data locations (GEN-FREEZERS ONLY; no VM here).
 *
 * Mirrors tests/fixtures/rop2-routes/chain-paths.mjs. Every non-tracked input
 * (maps / manifest / content / pack dims) resolves through the same
 * first-existing convention used by tests/rop3-*.test.js, so a regeneration
 * either runs from staged pack data or FAILS LOUDLY — never silently skips.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');

const pick = (label, candidates) => {
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error(
    `rop3-routes chain: no ${label} found (looked at ${candidates.map((c) => path.relative(ROOT, c)).join(', ')}). `
    + 'Stage the pack first: public/assets3/ (maps.json, manifest.json, content.json).');
};

/** maps.json: staged runtime pack first, then the analysis working copy. */
export const MAPS_FILE = pick('maps.json', [
  path.join(ROOT, 'public', 'assets3', 'maps.json'),
  path.join(ROOT, '.analysis', 'rop3', 'assets', 'maps.json'),
]);

/** RoP3 manifest (room-core image dims). */
export const MANIFEST_FILE = pick('manifest.json', [
  path.join(ROOT, 'public', 'assets3', 'manifest.json'),
  path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json'),
]);

/** content.json (endings[].section, catalogs): staged pack first. */
export const CONTENT_FILE = pick('content.json', [
  path.join(ROOT, 'public', 'assets3', 'content.json'),
]);

/** Per-ending spec metadata (title/section, vendored trimmed copy). */
export const ENDINGS_META_FILE = path.join(HERE, 'endings-meta.json');