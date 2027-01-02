// @ts-check
/**
 * Pack-1 title art resolution, ending catalog/source readers, and pure title-menu plan assembly.
 */

import { MENU_IMAGE_LOAD_CONCURRENCY } from '../state.js';
import {
  groupChildren,
  singleImage,
} from '../../../../resources/assets.js';
import {
  getEndingDsc,
  getEndingOutline,
  getEndingTitle,
} from '../../../../resources/catalogs.js';
import { getLinkedText } from '../../../../resources/linked-text.js';
import {
  describeEndingDetail,
  describeEndingGrid,
  normalizeEndingSource,
} from '../../presentation/ui/native-title-menu.js';
import {
  confirmationPlan,
  deleteNoticePlan,
  endingDetailPlan,
  endingGridPlan,
  mainMenuPlan,
  newGamePlan,
} from '../../presentation/render/native-title-menu.js';
import {
  stateOf,
  titleBucket,
  packIdOf,
  safeCurrentProfileForTitle,
} from './shared.js';

// ---------------------------------------------------------------------------
// Title art, plans, and menu lifecycle
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @param {string} recordName
 * @returns {Array<{ url: string, format: any }>}
 */
export function titleImageItems(c, recordName) {
  return groupChildren(stateOf(c)?.assets?.manifest ?? null, recordName)
    .map(/** @type {(image: any) => any} */ ((image) => ({ url: image.src, format: image.format })));
}

/**
 * Bounded parallel image-group loader for cold-network title paths. Starts
 * up to `limit` (default 8) loads at once, retains exact input order
 * (duplicates keep their slots), maps per-child failures to null, and
 * passes missing groups (null/undefined) through as null — the same
 * contract as `src/app.js` `loadMenuImagesBounded`.
 * @param {any} items
 * @param {(item: any, index: number) => any} loadOne
 * @param {number} [limit]
 * @returns {Promise<any>}
 */
async function loadTitleImagesBounded(items, loadOne, limit = MENU_IMAGE_LOAD_CONCURRENCY) {
  if (!items) return null;
  const list = Array.isArray(items) ? items : [...items];
  const out = new Array(list.length);
  if (list.length === 0) return out;
  const cap = Number.isInteger(limit) && limit > 0 ? limit : MENU_IMAGE_LOAD_CONCURRENCY;
  const workers = Math.max(1, Math.min(cap, list.length));
  let next = 0;
  async function run() {
    while (true) {
      const index = next;
      next += 1;
      if (index >= list.length) return;
      try {
        out[index] = await loadOne(list[index], index);
      } catch {
        /* expected: per-child load failure maps to null like the sequential loader */
        out[index] = null;
      }
    }
  }
  const pending = [];
  for (let w = 0; w < workers; w += 1) pending.push(run());
  await Promise.all(pending);
  return out;
}

/**
 * Immutable ending source from the same current profile as the grid.
 * @param {any} c
 * @returns {any}
 */
export function titleEndingsSource(c) {
  try {
    return normalizeEndingSource(safeCurrentProfileForTitle(c) ?? []);
  } catch {
    /* expected: profile normalization never breaks the title grid */
    return normalizeEndingSource([]);
  }
}

/**
 * Catalog reader for unlocked endings only (locked ids never reach it).
 * @param {any} c
 * @returns {{ title: (id: any) => any, outline: (id: any) => any, dsc: (id: any) => any }}
 */
export function titleCatalogReader(c) {
  const catalogs = stateOf(c)?.assets?.catalogs ?? null;
  return {
    title: (id) => getEndingTitle(catalogs, id),
    outline: (id) => getEndingOutline(catalogs, id),
    dsc: (id) => getEndingDsc(catalogs, id),
  };
}

/**
 * Pure plan assembly for one title state (null on the splash view).
 * @param {any} c
 * @param {any} state
 * @returns {any}
 */
export function buildTitleMenuPlan(c, state) {
  if (!state || state.view === 'title') return null;
  const defs = titlePlanDefs(c);
  if (state.view === 'main') return mainMenuPlan(state, defs);
  if (state.view === 'new') return newGamePlan(state, defs);
  if (state.view === 'confirm') return titleConfirmPlan(c, state, defs);
  if (state.view === 'delete-notice') return titleDeleteNoticePlan(c, state, defs);
  if (state.view === 'endings' || state.view === 'ending-detail') return titleEndingsPlan(c, state, defs);
  throw new RangeError(`native title: unknown view ${String(state.view)}`);
}

/**
 * @param {any} c
 * @returns {{ rcm: any, rcno: any }}
 */
function titlePlanDefs(c) {
  const sprites = stateOf(c)?.assets?.sprites ?? null;
  return { rcm: sprites?.get?.('s/RCM') ?? null, rcno: sprites?.get?.('s/RCNO') ?? null };
}

/**
 * @param {any} c
 * @param {any} state
 * @param {any} defs
 * @returns {any}
 */
function titleConfirmPlan(c, state, defs) {
  const assets = stateOf(c)?.assets ?? {};
  const title = titleBucket(c);
  return confirmationPlan(state, defs, {
    loadText: /** @type {(id: any) => any} */ ((id) => getLinkedText(assets.linkedText, 'load', id)),
    preview: title?.titleCheckpoint?.preview ?? (state.afterDeleteNotice ? title?.deletedCheckpointPreview : null),
  });
}

/**
 * @param {any} c
 * @param {any} state
 * @param {any} defs
 * @returns {any}
 */
function titleDeleteNoticePlan(c, state, defs) {
  const assets = stateOf(c)?.assets ?? {};
  return deleteNoticePlan(state, defs, {
    loadText: /** @type {(id: any) => any} */ ((id) => getLinkedText(assets.linkedText, 'load', id)),
    preview: titleBucket(c)?.deletedCheckpointPreview,
  });
}

/**
 * @param {any} c
 * @param {any} state
 * @param {any} defs
 * @returns {any}
 */
function titleEndingsPlan(c, state, defs) {
  const endings = titleEndingsSource(c);
  const reader = titleCatalogReader(c);
  const grid = describeEndingGrid(state, endings, /** @type {any} */ (reader));
  if (state.view === 'endings') return endingGridPlan(state, defs, grid);
  const selected = state.endingDetail;
  if (!selected) throw new Error('native title: ending detail without selection');
  return endingDetailPlan(state, defs, grid, describeEndingDetail(selected.id, endings, reader));
}

/**
 * Resolve original title art (decoded canvases, cached by the renderer).
 * @param {any} c
 * @param {any} [options]
 * @returns {Promise<any>}
 */
export async function resolveTitleArt(c, options = {}) {
  // Sprite image groups (NOT the definition records s/RCM/s/RCNO,
  // which hold no imageIds): s/RMM carries the 31 row images, s/RMNO
  // the 19 notebook images the parts index into. Any missing child
  // throws BEFORE the synchronous commit so the last good frame is
  // retained instead of a partial paint.
  const assets = stateOf(c)?.assets ?? {};
  const renderer = c?.renderer ?? null;
  const packId = packIdOf(c);
  /** @type {(name: string) => Promise<any>} */
  const single = async (name) => {
    let rec = null;
    try {
      rec = singleImage(assets.manifest ?? null, name);
    } catch {
      throw new Error(`native title art unavailable: ${name}`);
    }
    // S20-01: pack-1 title frame and menu share renderTitle's native-PNG gamma key for i/RTBP
    const img = await renderer.loadImage(rec.src, rec.format, { discardGamma: packId === 1 });
    if (!img) throw new Error(`native title art unavailable: ${name}`);
    return img;
  };
  /** @type {(name: string) => Promise<any>} */
  const group = async (name) => {
    let items = null;
    try {
      items = titleImageItems(c, name);
    } catch {
      throw new Error(`native title art unavailable: ${name}`);
    }
    // Pack1 RMM uses the native PNG decoder's uncorrected RGB samples.
    const decode = packId === 1 && name === 's/RMM' ? { discardGamma: true } : undefined;
    const out = await loadTitleImagesBounded(items ?? [], (item) => renderer.loadImage(item.url, item.format, decode));
    for (const img of out ?? []) {
      if (!img) throw new Error(`native title art unavailable: ${name}`);
    }
    return out ?? [];
  };
  const includeMainSprite = options?.includeMainSprite !== false;
  const [background, rmm, rmno, rmmt, rmgm, rmkw, rpt1] = await Promise.all([
    single('i/RTBP'), includeMainSprite ? group('s/RMM') : Promise.resolve([]), group('s/RMNO'), group('p/RMMT'),
    group('p/RMGM'), group('p/RMKW'), group('c/RPT1'),
  ]);
  return { background, rmm, rmno, rmmt, rmgm, rmkw, rpt1 };
}
