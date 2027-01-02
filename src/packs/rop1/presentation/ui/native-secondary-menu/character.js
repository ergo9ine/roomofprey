// @ts-check
import { getCharacterDsc, getCharacterProfile, getProfileHeight, getProfileJob, getProfileName, getProfileSex, getProfileSkill, getProfileWeight, getUiText } from '../../../../../resources/catalogs.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT, DSCR_TEXT, pointInRect, isCancelTouch, scrollBarHit } from './shared.js';
import { withRevision, withOwner } from './owner.js';

// ---------------------------------------------------------------------------
// 1. Normal character list + profile detail
// ---------------------------------------------------------------------------

export const CHAR_PAGE_SIZE = 5;

export function charRowOriginOf(/** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  return Object.freeze({ x: 68, y: (lcdH >> 1) - 80 });
}

export const CHAR_ROW_ORIGIN = charRowOriginOf(LOGICAL_HEIGHT);

export const CHAR_ROW_PITCH = 21;

export const CHAR_ROW_ZONE = Object.freeze({ w: 92, h: 11 });

export const CHAR_SCROLLBAR = Object.freeze({ x: 175, y: 117, length: 88 });

export function requireCharStates(/** @type {any} */ charStates) {
  if (!Array.isArray(charStates) || charStates.length !== 25) {
    throw new TypeError('secondary-menu: charStates must hold 25 rows');
  }
  charStates.forEach((/** @type {any} */ v, /** @type {any} */ i) => {
    if (!Number.isInteger(v) || v < 0 || v > 3) throw new RangeError(`secondary-menu: charStates[${i}] must be 0..3`);
  });
  return charStates;
}

/**
 * Normal list rows (CharMenu_init mode1): states 1 OR 2, ascending rows
 * 0..24. Each entry keeps its catalog row identity plus profile text.
 * Transfer filtering (mode0, state1 only) belongs to the first slice and
 * is never applied here.
 */

export function buildCharacterRows(/** @type {any} */ charStates, /** @type {any} */ catalogs) {
  requireCharStates(charStates);
  if (!catalogs) throw new TypeError('secondary-menu: catalogs required');
  const rows = [];
  for (let row = 0; row < 25; row++) {
    const state = charStates[row];
    if (state !== 1 && state !== 2) continue;
    const profile = getCharacterProfile(catalogs, row);
    rows.push(Object.freeze({
      row,
      profile,
      state,
      name: getProfileName(catalogs, profile),
      skill: getProfileSkill(catalogs, profile),
      job: getProfileJob(catalogs, profile),
      sex: getProfileSex(catalogs, profile),
      dsc: getCharacterDsc(catalogs, row),
    }));
  }
  return Object.freeze(rows);
}

/** Row origin for visible page row r (0..4). */
export function characterRowOrigin(/** @type {any} */ r, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  if (!Number.isInteger(r) || r < 0 || r >= CHAR_PAGE_SIZE) throw new RangeError('secondary-menu: bad char page row');
  const origin = charRowOriginOf(lcdH);
  return Object.freeze({ x: origin.x, y: origin.y + CHAR_ROW_PITCH * r });
}

/**
 * Touch zone for visible page row r.
 * Approved ROP1-B215 (S05-T08) / ROP1-B221 (S05-V01): CharMenu_drawChar
 * 0x2f6f4..0x2f704 paints the p/RMGC sex symbol 5x9 at (108,rowY+5) anchor
 * 0x24 (x103..107, rowY-4..rowY+4), CharMenu_drawBg 0x2f8b0..0x2f8c8 paints
 * the selected p/RMGM[3] 36x6 underline at (86,rowY+10) anchor 0x11
 * (x68..103, rowY+10..rowY+15) and the job label (ItemData_DrawText at
 * x128) inks four-syllable jobs to x170. The native CharMenu_OnMsgOpen
 * 0x2f96c row is 92x11 at (68,rowY). Pack 1 takes the union rectangle of
 * the row and those drawn parts: x68..170 (103) by rowY-4..rowY+15 (20),
 * ahead of the scrollbar halves (V01). Packs 2-6 keep the native 92x11.
 */

export function characterRowZone(/** @type {any} */ r, /** @type {any} */ lcdH = LOGICAL_HEIGHT, /** @type {any} */ packId = null) {
  const o = characterRowOrigin(r, lcdH);
  if (packId === 1) return Object.freeze({ x: o.x, y: o.y - 4, w: 103, h: 20 });
  return Object.freeze({ x: o.x, y: o.y, w: CHAR_ROW_ZONE.w, h: CHAR_ROW_ZONE.h });
}

export function characterPageCount(/** @type {any} */ rows) {
  if (!Array.isArray(rows)) throw new TypeError('secondary-menu: rows required');
  return Math.max(1, Math.ceil(rows.length / CHAR_PAGE_SIZE));
}

/**
 * Normal character list state. `selectedIndex` is the index into the
 * full ascending row list; the page follows it. Frozen.
 */

export function createCharacterList(/** @type {any} */ { rows, selectedIndex = 0, revision = 0, owner = null } = {}) {
  if (!Array.isArray(rows) || rows.length === 0) throw new RangeError('secondary-menu: character list needs rows');
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= rows.length) {
    throw new RangeError('secondary-menu: bad character selection');
  }
  const base = Object.freeze({
    kind: 'char-list',
    rows,
    selectedIndex,
    page: Math.floor(selectedIndex / CHAR_PAGE_SIZE),
    pageCount: characterPageCount(rows),
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

/**
 * Visible page entries with their page-row geometry.
 * Approved ROP1-B215 (S05-T08): CharMenu_drawBg 0x2f754..0x2f760 derives
 * rowY from the supplied display half-height minus 80 (_lcdG+0x50 holds
 * height>>1, DM_Initialize 0x34c30), so the row target follows the same
 * lcdH as the row text: at 240x480 the Pack-1 union starts at y156, not 116.
 */

export function characterVisibleRows(/** @type {any} */ state, /** @type {any} */ packId = null, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  if (!state || state.kind !== 'char-list') throw new TypeError('secondary-menu: char-list required');
  const start = state.page * CHAR_PAGE_SIZE;
  return Object.freeze(state.rows.slice(start, start + CHAR_PAGE_SIZE).map((/** @type {any} */ entry, /** @type {any} */ r) => Object.freeze({
    ...entry,
    pageRow: r,
    origin: characterRowOrigin(r, lcdH),
    zone: characterRowZone(r, lcdH, packId),
    listIndex: start + r,
    selected: start + r === state.selectedIndex,
  })));
}

function moveCharacterSelection(/** @type {any} */ state, /** @type {any} */ delta) {
  const n = state.rows.length;
  const selectedIndex = (state.selectedIndex + delta + n) % n;
  return withRevision(Object.freeze({
    ...state,
    selectedIndex,
    page: Math.floor(selectedIndex / CHAR_PAGE_SIZE),
  }), state.ownerRevision ?? 0);
}

/**
 * Character list keys. Native codes: up -1 / ASCII 2, down -2 / ASCII 8,
 * left native -3 / ASCII 4 (CharMenu_KeyPressed 0x2fa70), OK -5 / ASCII 5,
 * cancel -16. Returns { state, effect }.
 */

export function characterListKey(/** @type {any} */ state, /** @type {any} */ key) {
  if (!state || state.kind !== 'char-list') throw new TypeError('secondary-menu: char-list required');
  if (key === -1 || key === 2) return { state: moveCharacterSelection(state, -1), effect: null };
  if (key === -2 || key === 8) return { state: moveCharacterSelection(state, 1), effect: null };
  if (key === -3 || key === 4 || key === -16) {
    return { state, effect: Object.freeze({ type: 'close', reason: key === -16 ? 'cancel' : 'notebook-overview' }) };
  }
  if (key === -5 || key === 5) {
    const entry = state.rows[state.selectedIndex];
    return { state, effect: Object.freeze({ type: 'open-character-detail', row: entry.row, listIndex: state.selectedIndex }) };
  }
  return { state, effect: null };
}

/**
 * Character list touch (first-rectangle priority, strict upper bounds
 * per Approved ROP1-B136): cancel first, then row zones. Different row
 * selects; already-selected row confirms (native Menu_ProcessTouchListPage).
 */

export function characterListTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context = {}) {
  if (!state || state.kind !== 'char-list') throw new TypeError('secondary-menu: char-list required');
  const lcdW = context?.lcdW ?? context?.w ?? LOGICAL_WIDTH;
  const lcdH = context?.lcdH ?? context?.h ?? LOGICAL_HEIGHT;
  if (isCancelTouch(x, y, lcdW, lcdH)) {
    return { state, effect: Object.freeze({ type: 'close', reason: 'cancel' }) };
  }
  const visible = characterVisibleRows(state, context?.packId ?? null, lcdH);
  for (const entry of visible) {
    if (pointInRect(x, y, entry.zone)) {
      if (entry.listIndex === state.selectedIndex) {
        return { state, effect: Object.freeze({ type: 'open-character-detail', row: entry.row, listIndex: entry.listIndex }) };
      }
      const next = withRevision(Object.freeze({
        ...state, selectedIndex: entry.listIndex, page: Math.floor(entry.listIndex / CHAR_PAGE_SIZE),
      }), state.ownerRevision ?? 0);
      return { state: next, effect: null };
    }
  }
  const barTouch = characterScrollBarTouch(state, x, y, context);
  if (barTouch) return barTouch;
  return { state, effect: null };
}

function characterScrollBarTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context) {
  // Approved ROP1-B105 (S12-V01, round 9): the APK dispatches CharMenu scrollbar touch halves even when pageCount <= 1; the port requires pageCount > 1.
  if ((state.pageCount ?? characterPageCount(state.rows)) <= 1) return null;
  // Approved ROP1-B210 (S05-T03): Pack 1 extends the lower half over the
  // drawn arrow; packs 2-6 keep the native half.
  const half = scrollBarHit(CHAR_SCROLLBAR.x, CHAR_SCROLLBAR.y, CHAR_SCROLLBAR.length, x, y,
    context?.packId === 1 ? CHAR_SCROLLBAR.y : null);
  if (half === 'up' || half === 'down') {
    return { state: moveCharacterSelection(state, half === 'up' ? -1 : 1), effect: null };
  }
  return null;
}

/**
 * Profile detail (CharInfoMenu): stores the selected catalog row,
 * resolves profile via RDI5, loads portrait p/RMPF[profileId-1].
 * Detail preserves the list selection/page for the return trip and
 * performs no read mutation. Unavailable portraits stay explicit:
 * `portraitAvailable` is false when profileId-1 has no portrait child
 * (APK has 8 portraits for 11 profiles) — never fabricated artwork.
 */

export function createCharacterDetail(/** @type {any} */ { row, listIndex = 0, page = 0, catalogs, portraitCount = 8, revision = 0, owner = null }) {
  if (!Number.isInteger(row) || row < 0 || row >= 25) throw new RangeError('secondary-menu: bad character row');
  if (!catalogs) throw new TypeError('secondary-menu: catalogs required');
  const profile = getCharacterProfile(catalogs, row);
  const portraitIndex = profile - 1;
  const base = Object.freeze({
    kind: 'char-detail',
    row,
    listIndex,
    page,
    profile,
    portraitIndex,
    portraitAvailable: Number.isInteger(portraitIndex) && portraitIndex >= 0 && portraitIndex < portraitCount,
    name: getProfileName(catalogs, profile),
    job: getProfileJob(catalogs, profile),
    skill: getProfileSkill(catalogs, profile),
    sex: getProfileSex(catalogs, profile),
    sexText: getUiText(catalogs, 21 + getProfileSex(catalogs, profile)),
    weight: getProfileWeight(catalogs, profile),
    height: getProfileHeight(catalogs, profile),
    dsc: getCharacterDsc(catalogs, row),
    dscLengthPrefix: catalogs.groups['5'].rows[row].size - 2,
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

/** Detail field geometry (width-240 branch, baseY = centerY - 67). */
export const CHAR_DETAIL_GEOMETRY = Object.freeze({
  portrait: Object.freeze({ x: 98, y: 153, anchor: 0x12, w: 52, h: 60 }),
  name: Object.freeze({ x: 168, y: 133, align: 'right' }),
  sex: Object.freeze({ x: 168, y: 152, align: 'right' }),
  weight: Object.freeze({ x: 168, y: 170, align: 'right', format: '%u kg' }),
  height: Object.freeze({ x: 168, y: 188, align: 'right', format: '%u cm' }),
  job: Object.freeze({ x: 168, y: 207, align: 'right' }),
  dsc: DSCR_TEXT,
});

/**
 * Detail input: ANY screen touch, OK, or cancel returns to the same
 * list selection (CharMenu_OnMsgOpen(0)); other keys are ignored.
 */

export function characterDetailKey(/** @type {any} */ detail, /** @type {any} */ key) {
  if (!detail || detail.kind !== 'char-detail') throw new TypeError('secondary-menu: char-detail required');
  if (key === -5 || key === 5 || key === -16) {
    return { state: detail, effect: Object.freeze({ type: 'close-character-detail', row: detail.row, listIndex: detail.listIndex }) };
  }
  return { state: detail, effect: null };
}

export function characterDetailTouch(/** @type {any} */ detail) {
  if (!detail || detail.kind !== 'char-detail') throw new TypeError('secondary-menu: char-detail required');
  return { state: detail, effect: Object.freeze({ type: 'close-character-detail', row: detail.row, listIndex: detail.listIndex }) };
}
