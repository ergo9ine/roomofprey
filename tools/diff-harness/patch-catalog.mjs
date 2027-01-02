// Per-pack approved-patch catalog loader for the diff harness (Domain B).
//
// Merges the pack's declarative patch policy (declared write-sets) on top of
// the comparator's `APPROVED_PATCH_CATALOG`, normalizing entries that lack an
// explicit write-set to a safe default. The merged map is frozen and the
// shared `APPROVED_PATCH_CATALOG` is never mutated.
import { APPROVED_PATCH_CATALOG } from './comparator.mjs';

// Raw ARM32 C-pointer / vtable / guest-memory fields with no JS semantic
// counterpart; excluded from semantic-scope state comparison by default.
export const DEFAULT_SEMANTIC_EXCLUDES = Object.freeze([
  'owners',
  'loadWhat',
  'loadStep',
  'mainFrame',
  'frameVtable',
  'gameDataSha256',
  'gameDataHead',
]);

const DEFAULT_CHANNELS = Object.freeze(['state', 'ledgers', 'visual']);
const DEFAULT_PATHS = Object.freeze(['state', 'ledgers', 'visual']);

const PACK_POLICY_SOURCES = Object.freeze({
  2: Object.freeze({
    modulePath: '../../src/packs/rop2/domain/patches/policy.js',
    exportName: 'ROP2_APPROVED_PATCHES',
  }),
  3: Object.freeze({
    modulePath: '../../src/packs/rop3/domain/patches/policy.js',
    exportName: 'ROP3_APPROVED_PATCHES',
  }),
  4: Object.freeze({
    modulePath: '../../src/packs/rop4/domain/patches/policy.js',
    exportName: 'ROP4_PATCH_CATALOG',
  }),
});

function normalizePack(pack) {
  if (Number.isInteger(pack) && pack >= 1 && pack <= 4) return pack;
  if (typeof pack === 'string') {
    const match = /^(?:rop)?([1-4])$/i.exec(pack.trim());
    if (match) return Number(match[1]);
  }
  throw new RangeError(`loadPackPatchCatalog: pack must be 1..4, got ${String(pack)}`);
}

function normalizeEntry(id, entry) {
  const src = entry && typeof entry === 'object' ? entry : {};
  const channels = Array.isArray(src.channels) && src.channels.length > 0
    ? [...src.channels]
    : [...DEFAULT_CHANNELS];
  const paths = Array.isArray(src.paths) && src.paths.length > 0
    ? [...src.paths]
    : [...DEFAULT_PATHS];
  const description = src.description ?? src.title ?? src.summary ?? `Approved patch ${id}`;
  return Object.freeze({
    ...src,
    id,
    description,
    channels: Object.freeze(channels),
    paths: Object.freeze(paths),
  });
}

/**
 * Load the merged approved-patch catalog for one pack.
 *
 * Starts from the `APPROVED_PATCH_CATALOG` entries for the pack's prefix
 * (`ROP1-` for pack 1, which has no separate policy module to merge) and
 * overlays the pack policy's declared IDs (packs 2-4), filling any missing
 * `channels`/`paths` write-set with the safe default.
 *
 * @param {number|string} pack Pack number 1..4 (or 'rop1'..'rop4').
 * @returns {Promise<Readonly<Record<string, object>>>} Frozen merged catalog.
 */
export async function loadPackPatchCatalog(pack) {
  const packNum = normalizePack(pack);
  const prefix = `ROP${packNum}-`;
  const merged = {};
  for (const [id, entry] of Object.entries(APPROVED_PATCH_CATALOG)) {
    if (id.startsWith(prefix)) merged[id] = normalizeEntry(id, entry);
  }

  const source = PACK_POLICY_SOURCES[packNum];
  if (source) {
    let policyModule = null;
    try {
      policyModule = await import(source.modulePath);
    } catch {
      policyModule = null;
    }
    const declared = policyModule?.[source.exportName];
    if (declared && typeof declared === 'object') {
      for (const [id, entry] of Object.entries(declared)) {
        merged[id] = normalizeEntry(id, entry);
      }
    }
  }

  return Object.freeze(merged);
}
