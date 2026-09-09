/** Tracked static-reach data locations (GEN-FREE; no VM here).
 *
 * The pack-1 static reachability deriver reads staged pack data or fails
 * LOUDLY, never silently skips. Pack 1 has no regen script by design (see
 * the package.json rop1:regen diff in .analysis/rop1/static-reach.md).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');

const pick = (label, candidates) => {
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error(
    `rop1-routes chain: no ${label} found (looked at ${candidates.map((c) => path.relative(ROOT, c)).join(', ')}).`,
  );
};

/** maps.json: staged runtime pack (pack 1 boots from public/assets/). */
export const MAPS_FILE = pick('maps.json', [
  path.join(ROOT, 'public', 'assets', 'maps.json'),
]);

/** catalogs.json: item mix (combine) + disAsm tables for the item closure. */
export const CATALOGS_FILE = pick('catalogs.json', [
  path.join(ROOT, 'public', 'assets', 'catalogs.json'),
]);
