// @ts-check
/**
 * Pause visibility for the Pack 6 inspect only UI audit.
 * Form 17 rail rows follow mounted menu queries and Collection artwork state.
 */
import { ROP6_INGAMEMENU_CHROME_BLOBS, ROP6_INGAMEMENU_CHILD_JOIN, ROP6_INGAMEMENU_LINKS,
  ROP6_INGAMEMENU_MODE_SHOW } from '../ui/menus.js';
const ARTWORK_OFFSET = ROP6_INGAMEMENU_CHROME_BLOBS.artworkScreen;
const ARTWORK_NAME = 'm_pnlArtworkScreen';
const RAIL_BUTTONS = new Set([
  ...ROP6_INGAMEMENU_MODE_SHOW.map((entry) => entry.names.touch),
  ...Object.values(ROP6_INGAMEMENU_LINKS).map((link) => link.twinName),
]);
const CHILD_FORM_IDS = new Set(ROP6_INGAMEMENU_CHILD_JOIN.map((entry) => entry.formId));
/** @param {any} value @returns {boolean} */
function isObj(value) { return Boolean(value) && typeof value === 'object'; }
/** @param {any} value @returns {boolean} */
function isFiniteNum(value) { return typeof value === 'number' && Number.isFinite(value); }
/** @param {any} value @param {number} min @param {number} max @returns {number | null} */
function boundedInt(value, min, max) { return Number.isInteger(value) && value >= min && value <= max ? value : null; }
/** @param {any} model @param {string} method @param {any} arg @returns {boolean | null} */
function queryShown(model, method, arg) {
  const fn = model?.[method];
  if (typeof fn !== 'function') return null;
  try {
    const shown = fn.call(model, arg);
    return typeof shown === 'boolean' ? shown : null;
  } catch {
    return null;
  }
}
/** @param {any} ingame @param {any} model @returns {boolean} */
function artworkShownOf(ingame, model) {
  if (ingame?.menuMode?.driver === 'CollectionMenu') {
    const state = ingame.menuMode.screen?.state;
    return !!(state?.artOpen || state?.artFade);
  }
  try { return Boolean(model?.artworkScreen); } catch { return false; }
}
/** @param {any} screen @param {any} model @param {boolean} artFull @param {(offset:number|null, name:string, shown:boolean)=>void} remember @returns {void} */
function rememberPauseRows(screen, model, artFull, remember) {
  const rows = Array.isArray(screen?.rows) ? screen.rows : [];
  for (const row of rows) {
    const mode = boundedInt(row?.mode, 0, 4) ?? boundedInt(row?.index, 0, 4);
    const shown = mode === null ? null : queryShown(model, 'rowTouchShown', mode);
    if (mode !== null && shown !== null) remember(boundedInt(row?.offset, 0, 0xffffff), ROP6_INGAMEMENU_MODE_SHOW[mode].names.touch, artFull ? false : shown);
  }
}
/** @param {any} ingame @returns {any} */
function shownContextOf(ingame) {
  const screen = isObj(ingame?.menu?.screen) ? ingame.menu.screen : null;
  const model = isObj(screen?.menu) ? screen.menu : null;
  const artFull = artworkShownOf(ingame, model);
  /** @type {Map<string, boolean>} */
  const byKey = new Map();
  /** @param {number | null} offset @param {string} name @param {boolean} shown @returns {void} */
  const remember = (offset, name, shown) => {
    if (offset !== null) byKey.set(`o${offset}`, shown);
    if (typeof name === 'string') byKey.set(`n${name}`, shown);
  };
  if (artFull) {
    for (const entry of ROP6_INGAMEMENU_MODE_SHOW) remember(entry.touchOffset, entry.names.touch, false);
    for (const [which, link] of Object.entries(ROP6_INGAMEMENU_LINKS)) if (which !== 'cancel') remember(link.twin, link.twinName, false);
  }
  rememberPauseRows(screen, model, artFull, remember);
  for (const [which, link] of Object.entries(ROP6_INGAMEMENU_LINKS)) {
    const shown = queryShown(model, 'linkTouchShown', which);
    if (shown !== null) remember(link.twin, link.twinName, artFull && which !== 'cancel' ? false : shown);
  }
  // Pre-child cancel routing checks the rect before link visibility.
  if (ingame?.menuMode && screen?.cancel?.rect) remember(ROP6_INGAMEMENU_LINKS.cancel.twin, ROP6_INGAMEMENU_LINKS.cancel.twinName, true);
  return { byKey, artFull };
}
/** @param {any} row @param {any} ctx @param {boolean} removeArtwork @returns {boolean} */
function applyPauseRow(row, ctx, removeArtwork) {
  if (!isObj(row) || boundedInt(row.formId, 1, 56) !== 17) return true;
  if (boundedInt(row.offset, 0, 0xffffff) === ARTWORK_OFFSET || row.name === ARTWORK_NAME) {
    if (removeArtwork && !ctx.artFull) return false;
    row.visible = ctx.artFull; row.touchable = ctx.artFull;
    return true;
  }
  const offset = boundedInt(row.offset, 0, 0xffffff);
  const shown = ((offset !== null && ctx.byKey.has(`o${offset}`)) ? ctx.byKey.get(`o${offset}`)
    : (typeof row.name === 'string' ? ctx.byKey.get(`n${row.name}`) : undefined)) ?? null;
  if (shown !== null) { row.visible = shown; row.touchable = shown; }
  return true;
}
/**
 * Update detached form 17 rows from the mounted pause menu.
 * Artwork targets are removed unless fullscreen artwork is showing.
 * @param {any} ingame @param {any} nodes @param {any} targets @returns {void}
 */
export function applyRoP6PauseVisibility(ingame, nodes, targets) {
  const ctx = shownContextOf(ingame);
  if (Array.isArray(nodes)) for (const row of nodes) applyPauseRow(row, ctx, false);
  if (!Array.isArray(targets)) return;
  for (let index = targets.length - 1; index >= 0; index -= 1) {
    if (!applyPauseRow(targets[index], ctx, true)) targets.splice(index, 1);
  }
}
/** @param {any} stackList @param {number} base @param {number} modalLayer @returns {boolean} */
function isPauseChildStack(stackList, base, modalLayer) {
  const pauseEntry = stackList[base];
  const childEntry = stackList[modalLayer];
  const childId = boundedInt(childEntry?.formId, 1, 56);
  return isObj(pauseEntry) && boundedInt(pauseEntry.formId, 1, 56) === 17 && pauseEntry.source === 'pause-menu'
    && isObj(childEntry) && childEntry.source === 'pause-mode' && childId !== null && childId >= 18 && childId <= 22 && CHILD_FORM_IDS.has(childId);
}
/**
 * Effective picker layer for a form 17 rail target ahead of its child.
 * Inactive or raw items keep the base layer and artwork is never boosted.
 * @param {any} stackList @param {number} modalLayer @param {any} item @param {boolean} isTarget @param {number} layer @returns {number}
 */
export function rop6PausePickLayer(stackList, modalLayer, item, isTarget, layer) {
  const base = isFiniteNum(layer) ? layer : -1;
  if (!Array.isArray(stackList) || !isObj(item) || isTarget !== true) return base;
  if (!Number.isInteger(base) || !Number.isInteger(modalLayer) || modalLayer !== base + 1) return base;
  if (boundedInt(item.formId, 1, 56) !== 17 || item.visible === false || item.touchable === false) return base;
  if (item.source !== 'router') return base;
  if (typeof item.name !== 'string' || !RAIL_BUTTONS.has(item.name)) return base;
  if (!isPauseChildStack(stackList, base, modalLayer)) return base;
  return modalLayer + 0.5;
}
