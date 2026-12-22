// @ts-check
/**
 * Inspect only menu targets for the Pack 6 UI audit.
 * Summary form 19 and Collection form 21 read geometry from mounted state.
 * Theater forms 47 to 56 read current published hit targets from the dataset.
 * Nothing here dispatches input or writes screen state.
 */

import { ROP6_SUMMARY_RECTS } from '../ui/summary.js';
import {
  ROP6_COLLECTION_ART_GUARD_DRAWS, ROP6_COLLECTION_RECTS, ROP6_COLLECTION_TABTOUCH,
  rop6CollectionRowRect, rop6CollectionWindow,
} from '../ui/collection.js';
import { ROP6_THEATER_EDITOR_CATEGORIES } from '../ui/theater-editor-schema.js';
import { listBarHidden } from '../ui/theater-lists.js';
import { roP6TheaterBarTwinLive } from '../ui/theater.js';

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} AuditRect
 * @typedef {{ name: string, rect: AuditRect, clip?: AuditRect }} AuditTarget
 */

/** @param {any} value @returns {boolean} */
function isObj(value) { return Boolean(value) && typeof value === 'object'; }

/** @param {any} value @returns {boolean} */
function isFiniteNum(value) { return typeof value === 'number' && Number.isFinite(value); }

/** @param {any} value @param {number} min @param {number} max @returns {number | null} */
function boundedInt(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

/** @param {any} value @returns {AuditRect | null} */
function copyRect(value) {
  if (!isObj(value)) return null;
  const rect = { x: value.x, y: value.y, w: value.w, h: value.h };
  const ok = [rect.x, rect.y, rect.w, rect.h].every(isFiniteNum) && rect.w > 0 && rect.h > 0;
  return ok ? rect : null;
}

/** @param {AuditRect} a @param {AuditRect} b @returns {AuditRect} */
function intersectRect(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x);
  const h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y);
  return { x, y, w, h };
}

/** @param {AuditTarget[]} out @param {string} name @param {any} value @returns {void} */
function pushEntry(out, name, value) {
  const rect = copyRect(value);
  if (rect) out.push({ name, rect });
}

/** @param {any} screen @returns {AuditTarget[] | null} */
function summaryTargets(screen) {
  if (!isObj(screen) || typeof screen.tabCount !== 'function') return null;
  let raw;
  try { raw = screen.tabCount(); } catch { return null; }
  const count = boundedInt(raw, 0, ROP6_SUMMARY_RECTS.tabs.length);
  if (count === null) return null;
  /** @type {AuditTarget[]} */
  const out = [];
  pushEntry(out, 'scrollPrev', ROP6_SUMMARY_RECTS.scrollPrev);
  pushEntry(out, 'scrollNext', ROP6_SUMMARY_RECTS.scrollNext);
  pushEntry(out, 'cancel', ROP6_SUMMARY_RECTS.cancel);
  // Tabs stay last so their hits win over the scroll zone
  for (let t = 0; t < count; t += 1) pushEntry(out, `tab${t}`, ROP6_SUMMARY_RECTS.tabs[t]);
  return out;
}

/** @param {any} cur @param {any} st @param {AuditRect} base @returns {AuditTarget[]} */
function rowTargets(cur, st, base) {
  /** @type {AuditTarget[]} */
  const out = [];
  const sub = Array.isArray(cur.subs) && Number.isInteger(st.sub) ? cur.subs[st.sub] : null;
  if (!isObj(sub) || !Array.isArray(sub.rows)) return out;
  if (!isFiniteNum(cur.pitch) || cur.pitch <= 0) return out;
  const scroll = isFiniteNum(st.scroll) ? Math.trunc(st.scroll) : 0;
  const win = rop6CollectionWindow(sub.rows.length, scroll, cur.pitch, base.h);
  for (let i = win.first; i <= win.last; i += 1) {
    const row = sub.rows[i];
    if (!isObj(row)) continue;
    const isTrophy = cur.key === 'trophy';
    const isView = cur.key === 'artwork' || cur.key === 'sound';
    if (isTrophy ? row.claimable !== true : !isView || row.unlocked !== true) continue;
    const local = copyRect(isTrophy ? ROP6_COLLECTION_RECTS.claimBtn : ROP6_COLLECTION_RECTS.viewBtn);
    if (!local) continue;
    const origin = rop6CollectionRowRect(cur, i, win);
    const moved = copyRect({ x: origin.x + local.x, y: origin.y + local.y, w: local.w, h: local.h });
    if (!moved) continue;
    const rect = intersectRect(moved, base);
    if (rect.w > 0 && rect.h > 0) out.push({ name: `${isTrophy ? 'claim' : 'view'}${i}`, rect, clip: { ...base } });
  }
  return out;
}

/** @param {any} screen @returns {AuditTarget[] | null} */
function collectionTargets(screen) {
  if (!isObj(screen) || !isObj(screen.state) || !isObj(screen.model) || !Array.isArray(screen.model.modes)) return null;
  const st = screen.state;
  const modes = screen.model.modes;
  if (st.artOpen) {
    if (!isObj(st.artOpen)) return null;
    const age = isFiniteNum(st.artOpen.age) ? Math.trunc(st.artOpen.age) : 0;
    if (age < ROP6_COLLECTION_ART_GUARD_DRAWS) return [];
    const rect = copyRect(ROP6_COLLECTION_RECTS.artworkScreen);
    return rect ? [{ name: 'artworkScreen', rect }] : null;
  }
  const modeIndex = boundedInt(st.mode, 0, Math.min(3, modes.length - 1));
  const cur = modeIndex === null ? null : modes[modeIndex];
  const base = isObj(cur) ? copyRect(cur.base) : null;
  const catCount = isObj(cur) ? boundedInt(cur.catCount, 0, ROP6_COLLECTION_TABTOUCH.length) : null;
  if (!isObj(cur) || !base || catCount === null) return null;
  /** @type {AuditTarget[]} */
  const out = [];
  const modeLimit = Math.min(4, modes.length);
  for (let i = 0; i < modeLimit; i += 1) {
    if (isObj(modes[i])) pushEntry(out, `mode${i}`, modes[i].touch);
  }
  for (let t = 0; t < catCount; t += 1) pushEntry(out, `tab${t}`, ROP6_COLLECTION_TABTOUCH[t]);
  pushEntry(out, 'cancel', ROP6_COLLECTION_RECTS.cancel);
  out.push(...rowTargets(cur, st, base));
  return out;
}

const THEATER_HITS_MAX_LENGTH = 32768;
const THEATER_HITS_MAX_ENTRIES = 256;
const THEATER_TOUCH_NAME_RE = /^m_[A-Za-z0-9_]*Touch[A-Za-z0-9_]*$/;
const THEATER_HIT_SEGMENT_RE = /^([A-Za-z0-9_]+):(-?\d{1,4}),(-?\d{1,4}),(-?\d{1,4}),(-?\d{1,4})$/;
const THEATER_TEMPLATE_PREFIXES = Object.freeze([
  'm_pnlSceneItem_', 'm_pnlNormalItem_', 'm_pnlTalkItem_', 'm_pnlStoryItem_', 'm_sgStoryNameItem_',
]);
const THEATER_FORM48_TAB_NAMES = new Set([
  'm_pnlBottomBar_Touch_StartBtn', 'm_pnlBottomBar_Touch_StoryBtn', 'm_pnlBottomBar_Touch_SceneBtn',
  'm_pnlBottomBar_Touch_StorageBtn', 'm_pnlBottomBar_Touch_BoardBtn', 'm_pnlBottomBar_Touch_OtherBtn',
]);

/** @param {any} value @returns {boolean} */
function isTheaterTouchName(value) {
  return typeof value === 'string' && value.length >= 1 && value.length <= 128
    && THEATER_TOUCH_NAME_RE.test(value);
}

/**
 * Mounted touch names for one form.
 * @param {any} screen @param {number} formId @returns {Set<string> | null}
 */
function theaterMountedNames(screen, formId) {
  if (!isObj(screen) || !(screen.mounted instanceof Map)) return null;
  const entry = screen.mounted.get(formId);
  if (!isObj(entry) || !Array.isArray(entry.elements)) return null;
  /** @type {Set<string>} */
  const names = new Set();
  for (const element of entry.elements) {
    if (isObj(element) && isTheaterTouchName(element.name)) names.add(element.name);
  }
  return names;
}

/**
 * Whether the published theater marker matches the current base and popup forms.
 * @param {number} base @param {number | null} popupForm @param {number} formId @param {any} dataset @returns {boolean}
 */
function theaterDatasetMatches(base, popupForm, formId, dataset) {
  if (!isObj(dataset)) return false;
  // The hit screen marker tracks live publication after deferred transitions.
  // An explicit empty value there must suppress the lagging action marker.
  const raw = dataset.rop6TheaterHitScreen ?? dataset.rop6Theater;
  if (typeof raw !== 'string') return false;
  const expected = popupForm !== null ? `screen:${base}+${popupForm}` : `screen:${formId}`;
  if (!raw.startsWith(expected)) return false;
  const next = raw.charAt(expected.length);
  return next === '' || next === ':';
}

/**
 * One published hit segment with finite on-surface geometry.
 * @param {string} segment @returns {{ name: string, rect: AuditRect } | null}
 */
function parseTheaterHitSegment(segment) {
  const match = THEATER_HIT_SEGMENT_RE.exec(segment);
  if (!match || !isTheaterTouchName(match[1])) return null;
  const rect = { x: Number(match[2]), y: Number(match[3]), w: Number(match[4]), h: Number(match[5]) };
  if (![rect.x, rect.y, rect.w, rect.h].every(isFiniteNum)) return null;
  if (rect.w <= 0 || rect.h <= 0 || rect.w > 1280 || rect.h > 768) return null;
  if (rect.x < -1280 || rect.x > 1280 || rect.y < -768 || rect.y > 768) return null;
  if (rect.x + rect.w <= 0 || rect.y + rect.h <= 0 || rect.x >= 1280 || rect.y >= 768) return null;
  return { name: match[1], rect };
}

/**
 * Whether a whitelisted twin is inactive or handled per instance on this form.
 * @param {number} formId @param {any} state @param {string} name @returns {boolean}
 */
function theaterTargetExcluded(formId, state, name) {
  if (THEATER_TEMPLATE_PREFIXES.some((prefix) => name.startsWith(prefix))) return true;
  if ((formId === 48 || formId === 49 || formId === 54) && listBarHidden(state, name)) return true;
  if (formId === 48 && THEATER_FORM48_TAB_NAMES.has(name)) return true;
  if (formId === 54) {
    const category = ROP6_THEATER_EDITOR_CATEGORIES.find((entry) => entry.twin === name);
    if (category && !roP6TheaterBarTwinLive(category.cat, state.itemEditMode)) return true;
  }
  if (formId === 50) {
    const mode = isObj(state.popup) ? state.popup.mode : null;
    if (mode === 'board-search') {
      if (name === 'm_pnlTouch_CreateBtn') return true;
    } else if (name === 'm_pnlTouch_SearchBtn') return true;
  }
  if (formId === 51 && isObj(state.popup) && state.popup.mode === 'upload'
    && name === 'm_pnlTouch_UpdateBtn') return true;
  return false;
}

/**
 * Menu targets for an active Summary or Collection screen.
 * Unsupported forms and shapes return null without dispatching input.
 * @param {number} formId @param {any} screen @returns {AuditTarget[] | null}
 */
export function rop6AuditMenuTargets(formId, screen) {
  if (formId === 19) return summaryTargets(screen);
  if (formId === 21) return collectionTargets(screen);
  return null;
}

/**
 * Theater touch targets for forms 47 to 56 from the published hit dataset.
 * The screen state and dataset marker must agree on the current form and
 * each published name must match a mounted touch twin on that form.
 * @param {number} formId @param {any} screen @param {any} dataset @returns {AuditTarget[]}
 */
export function rop6AuditTheaterTargets(formId, screen, dataset) {
  const id = boundedInt(formId, 47, 56);
  if (id === null || !isObj(screen) || !isObj(screen.state)) return [];
  const state = screen.state;
  const base = boundedInt(state.screen, 43, 56);
  /** @type {number | null} */
  let popupForm = null;
  if (state.popup !== null && state.popup !== undefined) {
    if (!isObj(state.popup)) return [];
    popupForm = boundedInt(state.popup.form, 47, 56);
    if (popupForm === null) return [];
  }
  const effective = popupForm ?? base;
  if (effective !== id || base === null) return [];
  if (!theaterDatasetMatches(base, popupForm, id, dataset)) return [];
  const mountedNames = theaterMountedNames(screen, id);
  if (mountedNames === null) return [];
  const raw = isObj(dataset) ? dataset.rop6TheaterHits : null;
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > THEATER_HITS_MAX_LENGTH) return [];
  const segments = raw.split(';');
  if (segments.length > THEATER_HITS_MAX_ENTRIES) return [];
  /** @type {AuditTarget[]} */
  const out = [];
  /** @type {Set<string>} */
  const seen = new Set();
  for (const segment of segments) {
    const parsed = parseTheaterHitSegment(segment);
    if (!parsed || seen.has(parsed.name)) continue;
    if (!mountedNames.has(parsed.name)) continue;
    if (theaterTargetExcluded(id, state, parsed.name)) continue;
    seen.add(parsed.name);
    out.push({ name: parsed.name, rect: parsed.rect });
  }
  return out;
}
