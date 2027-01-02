// @ts-check
/* Extracted from ../menu.js; see that facade for the native citations. Behaviour unchanged. */
import { orderInGameKeywordIds } from '../../../application/collection.js';
import { keywordSwitchEnabled } from '../../../domain/data/catalogs.js';
import { ROP2_LEAF_GEOMETRY as L, ROP2_MENU_GEOMETRY as G, createMenuElement, dscPages } from '../../render/menu.js';
import { inZone } from './hit-tests.js';
import { KW_ACCESS_NEW_RUN } from './shared.js';
/**
 * @typedef {any} RoP2MenuHost
 * @typedef {any} RoP2MenuState
 * @typedef {any} RoP2MenuOwner
 * @typedef {Record<string, any>} RoP2MenuIntent
 * @typedef {Record<string, any>} RoP2MenuActionPlan
 * @typedef {any} RoP2MenuCtx
 * @typedef {any} RoP2MenuOpts
 * @typedef {{ x?: number, x0?: number, y: number, w: number, h: number }} RoP2MenuZone
 * @typedef {{ x0: number, y0: number, pitchX: number, pitchY: number, cellW: number, cellH: number }} RoP2MenuTouchZone
 */

/* _itemMenu total is the FIXED 12 (ItemMenu_init 0x58870 mov r3,#0xc). */
/**
 * @returns {number}
 */
export function menuItemTotal() {
  return L.item.slots;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {any} id
 * @returns {boolean}
 */
export function menuKwOn(m, id) {
  const { host } = m;
  // Per-entry enabled rule (GameData_getKeywordType @0x41ed4 passes states
  // 1/2/3: nonzero switch). Fail closed: unknown state or a throwing host
  // predicate reads as NOT enabled — an over-permissive gate IS the pack-2
  // spoiler defect.
  try {
    if (typeof host.isKeywordEnabled === 'function') return host.isKeywordEnabled(id) === true;
    if (typeof host.getKeywordSwitch === 'function') return keywordSwitchEnabled(host.getKeywordSwitch(id));
  } catch { return false; }
  return false;
}

/* Does the host expose the per-keyword switch bank the native GameData
 *  always carries? The native has no "unknown" state: a keyword is earned
 *  (switch 1/2/3) or not (0). A host with neither read cannot represent
 *  either, so its empty in-game list must not be mistaken for the native
 *  total==0 state the OK verb below reproduces. */
/**
 * @param {RoP2MenuOwner} m
 * @returns {boolean}
 */
export function menuHasKwSwitchSource(m) {
  const { host } = m;
  return typeof host.getKeywordSwitch === 'function' || typeof host.isKeywordEnabled === 'function';
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} [cat]
 * @returns {any[]}
 */
export function menuBuildKwList(m, cat = m.state.cat) {
  const { state, host, kwOn } = m;
  const content = host.getContent?.() ?? null;
  const all = (content?.keywords ?? []).filter((/** @type {any} */ k) => k.category === cat).map((/** @type {any} */ k) => k.id);
  // KeywordMenu_init 0x5a4d8: in-game totals getCountEnableKeywordType
  // (enabled only), out-of-game totals getCountAllKeywordType (all).
  if (state.inGame !== true) return all;
  if (typeof host.getKeywordSwitch === 'function') {
    // The in-game list order is [sw1 desc][sw2 desc][sw3 desc]
    // (getCountEnableKeywordType @0x41f8c: three getKeywordType @0x41ed4
    // passes, each scanning 164..0). Hosts without per-state reads keep
    // the legacy ascending filter below.
    const getSwitch = host.getKeywordSwitch;
    return orderInGameKeywordIds(all, (id) => {
      try { return getSwitch(id); } catch { return 0; }
    });
  }
  return all.filter(kwOn);
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} [cat]
 * @returns {number}
 */
export function menuCountEnableKeywords(m, cat = m.state.cat) {
  const { host, hasKwSwitchSource, kwOn } = m;
  const content = host.getContent?.() ?? null;
  const all = (content?.keywords ?? []).filter((/** @type {any} */ k) => k.category === cat).map((/** @type {any} */ k) => k.id);
  return hasKwSwitchSource() ? all.filter(kwOn).length : 0;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} [cat]
 * @returns {any[]}
 */
export function menuInitKwList(m, cat = m.state.cat) {
  const { state, buildKwList, countEnableKeywords } = m;
  m.kwListCat = cat;
  state.kwList = buildKwList(cat);
  state.kwSel = 0;
  if (state.inGame !== true) state.keyOpenCnt = countEnableKeywords(cat);
  return state.kwList;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} [cat]
 * @returns {any[]}
 */
export function menuKwIds(m, cat = m.state.cat) {
  const { state, buildKwList, initKwList } = m;
  if (cat === state.cat) {
    if (!Array.isArray(state.kwList) || m.kwListCat !== cat) {
      return initKwList(cat);
    }
    return state.kwList;
  }
  return buildKwList(cat);
}

/* The strip's enter-list arm (KeywordMenu_KeyPressedInTab @0x5ab48,
 *  reached by OK/DOWN/'5'/'8'): out of game the list takes the focus when
 *  it holds an entry (keyWordMenu[1] > 0 @0x5ab64); IN-GAME the tab must
 *  also be open — `_iKeywordAccessStatus[type] > 1` (@0x5abd8-0x5abe0,
 *  `cmp #1; bls` returns) — before `_keyWordTab := 0` (@0x5ac04). The arm
 *  writes ONLY the focus byte (@0x5abf8-0x5ac04, then return): the grid
 *  cursor stands (a strip->grid hop keeps sel; strip L/R and category
 *  taps reset it through KeywordMenu_init instead). */
/**
 * @param {RoP2MenuOwner} m
 * @returns {boolean}
 */
export function menuKwEnterList(m) {
  const { state, keywordTotal } = m;
  if (state.inGame === true) {
    const access = Array.isArray(state.kwAccess) ? state.kwAccess[state.cat] : KW_ACCESS_NEW_RUN[state.cat];
    if (!(access > 1)) return false;
  }
  if (!(keywordTotal() > 0)) return false;
  state.kwTab = 0;
  return true;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} [cat]
 * @returns {number}
 */
export function menuKeywordTotal(m, cat = m.state.cat) {
  const { host, kwIds } = m;
  const viaHost = host.getKeywordCountByCat?.(cat);
  if (Number.isInteger(viaHost) && viaHost >= 0) return viaHost;
  return kwIds(cat).length;
}

/* The Character leaf roster: `CharMenu_init(1, 0)` mode 1 (`_enAbledCharIdx`
 *  over SwitchChar in game, ListUp out of game). Hosts that only serve the
 *  mode-0 pass roster fall back to it. */
/**
 * @param {RoP2MenuOwner} m
 * @returns {any[]}
 */
export function menuCharRoster(m) {
  const { state, host } = m;
  const viaMode1 = typeof host.getCharRoster === 'function' ? host.getCharRoster(state.inGame !== false) : null;
  return viaMode1 ?? host.getRoster?.() ?? [];
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
export function menuElemForTab(m) {
  const { state, charRoster, keywordTotal } = m;
  if (state.installed === 0) return createMenuElement({ total: menuItemTotal(), rowsPerPage: G.grid.rows, cols: G.grid.cols, perPage: G.grid.cols * G.grid.rows });
  if (state.installed === 1) return createMenuElement({ total: charRoster().length, rowsPerPage: L.char.perPage, cols: 1, perPage: L.char.perPage });
  if (state.installed === 2) return createMenuElement({ total: keywordTotal(), rowsPerPage: L.keyword.rows, cols: L.keyword.cols, perPage: L.keyword.perPage });
  if (state.installed === 5) return createMenuElement({ total: 4, rowsPerPage: 4, cols: 1, perPage: 4 });
  return createMenuElement({ total: 1, rowsPerPage: 1, cols: 1, perPage: 1 });
}

/* GameData_getCountEnableProfile @0x40354: ids 10c..10c+9 whose switch
 *  is non-zero, in id order (_enAbledProfileIdx). */
/**
 * @param {RoP2MenuOwner} m
 * @param {any} [charId]
 * @returns {any[]}
 */
export function menuProfileIds(m, charId = m.state.charId) {
  const { host } = m;
  const content = host.getContent?.() ?? null;
  const all = (content?.profiles ?? []).filter((/** @type {any} */ p) => p.char === charId).map((/** @type {any} */ p) => p.id);
  if (typeof host.getProfileSwitch !== 'function') return all;
  return all.filter((/** @type {any} */ id) => { try { return (host.getProfileSwitch(id) | 0) !== 0; } catch { return false; } });
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
export function menuProfileElem(m) {
  const { profileIds } = m;
  const total = profileIds().length;
  return createMenuElement({ total, rowsPerPage: L.profile.grid.rowsPerPage, cols: L.profile.grid.cols, perPage: L.profile.grid.perPage });
}

/* _keyDscIdx+1: the keyword's illustration index (-1 = none). */
/**
 * @param {RoP2MenuOwner} m
 * @returns {number}
 */
export function menuKwImgIdx(m) {
  const { state, host } = m;
  const row = (host.getContent?.() ?? null)?.keywordById?.get(state.dscIdx);
  return Number.isInteger(row?.imgIdx) ? row.imgIdx : -1;
}

/* KeywordDscMenu_KeyPressed '0' @0x5afa8: shows ic/IMG_CU_%02d when the
 *  entry has one and its switch is non-zero (@0x5afdc); '0'/CLR while
 *  shown releases it (@0x5af48). */
/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
export function menuKwImgKey(m) {
  const { state, host, bump, kwImgIdx, kwOn } = m;
  if (state.kwImg !== null && state.kwImg !== undefined) { state.kwImg = null; bump(); host.onChange?.(); return { type: 'kw-img', img: null }; }
  const img = kwImgIdx();
  if (img === -1) return null;
  let sw = 0;
  try { sw = host.getKeywordSwitch?.(state.dscIdx) ?? (kwOn(state.dscIdx) ? 1 : 0); } catch { sw = 0; }
  if (!((sw ?? 0) & 0xff)) return null;
  state.kwImg = img;
  bump();
  host.onChange?.();
  return { type: 'kw-img', img };
}

/* MenuFrame_touchPageText @0x61e60 over the dsc page-text rect (body
 *  (26,225,188,94) → '8'; scroll bar (216,224,len 89): (212,215,10,20) → '2',
 *  (212,302,10,20) → '8'), only with more than one page ([0x14] > 0). */
/**
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @returns {string | null}
 */
export function menuDscTouchPage(m, x, y) {
  const { dscPageCount } = m;
  if (dscPageCount() <= 1) return null;
  if (inZone({ x: 26, y: 225, w: 188, h: 94 }, x, y)) return 'down';
  if (inZone({ x: 212, y: 215, w: 10, h: 20 }, x, y)) return 'up';
  if (inZone({ x: 212, y: 302, w: 10, h: 20 }, x, y)) return 'down';
  return null;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
export function menuTakeDscIntent(m) {
  const { state } = m;
  const it = state.lastDscIntent ?? undefined;
  state.lastDscIntent = null;
  return it;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {number}
 */
export function menuCharDscPageCount(m) {
  const { state, host } = m;
  const row = (host.getContent?.() ?? null)?.profileById?.get(state.dscIdx);
  return Math.max(1, dscPages(row).length);
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {number}
 */
export function menuDscPageCount(m) {
  const { state, host } = m;
  const content = host.getContent?.() ?? null;
  const row = content?.keywordById?.get(state.dscIdx);
  return Math.max(1, dscPages(row).length);
}
