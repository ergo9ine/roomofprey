// @ts-check
/* Rop2 collection-hub adapter — data module (split from collection-hub.js; the collection-hub.js facade is the public entrypoint). */
import { ROP2_COLLECTION_ENDMENU } from '../../../presentation/render/collection.js';
import { dscPages } from '../../../presentation/render/menu.js';
import { enabledKeywordIds, enabledProfileIds } from '../../../domain/data/catalogs.js';
import { getSwitchKeyword } from '../../../../../platform/classic/state.js';
import { getSwitchProfile, getSwitchListUpChar, CHAR_ROSTER_IDS } from '../../../domain/state.js';
import { callSeam } from '../../../../../platform/shell/surface-contract.js';
import { hubBankText, FALLBACK, sectionRows, endingOpenAt, liveCounts } from './shared.js';

/**
 * @typedef {any} Rop2CollectionHubRuntime
 */

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {number | null}
 */
export function exactHubGlobalFrame(hub) {
  const { ctx } = hub;
  if (typeof ctx.globalFrame === 'function') return ctx.globalFrame() | 0;
  if (typeof ctx.globalFrame === 'number') return ctx.globalFrame | 0;
  if (typeof ctx.session?.gameFrameCount === 'function') return ctx.session.gameFrameCount() | 0;
  if (typeof ctx.session?.gameFrameCount === 'number') return ctx.session.gameFrameCount | 0;
  if (typeof ctx.session?.gameoverFrameCount === 'function') return ctx.session.gameoverFrameCount() | 0;
  return null;
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {number}
 */
export function currentHubGlobalFrame(hub) {
  const { frames, exactGlobalFrame } = hub;
  return exactGlobalFrame() ?? frames.frames;
}

/* The word GameMenu_drawBack @0x4801c reads for THIS paint: the live
 *  process MainFrame seam first, then a host-supplied global clock, then
 *  the last stepped value. */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {number}
 */
export function liveHubMainFrame(hub) {
  const { ctx, state, exactGlobalFrame } = hub;
  const live = callSeam(ctx.session, 'collectionMainFrame');
  if (Number.isInteger(live)) return live | 0;
  const gf = exactGlobalFrame();
  return gf !== null ? gf : (state.mainFrame | 0);
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {any}
 */
export function hubContent(hub) {
  const { ctx } = hub;
  return ctx.content?.() ?? null;
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {any}
 */
export function hubGame(hub) {
  const { ctx } = hub;
  try {
    return callSeam(ctx.session, 'saveGameState') ?? null;
  } catch {
    return null;
  }
}

/* Native hub rows are the FIXED bank strings Text(4,15/16/17) (r7=0xf
 *  @0x745f8, +1/row @0x746c8) — never count strings. */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {string[]}
 */
export function hubMainLabels(hub) {
  const { content } = hub;
  const c = content();
  return [15, 16, 17].map((id, i) => hubBankText(c, 't/T_MAINM', id) ?? FALLBACK.labels[i]);
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {string}
 */
export function hubMainHeading(hub) {
  const { content } = hub;
  return hubBankText(content(), 't/T_MAINM', 13) ?? FALLBACK.heading;
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} cat
 * @returns {any[]}
 */
export function hubKeywordIds(hub, cat) {
  const { content } = hub;
  return enabledKeywordIds(content(), cat, null); // hub lists countAll (no predicate)
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} charId
 * @returns {any[]}
 */
export function hubProfileIds(hub, charId) {
  const { content, game } = hub;
  const g = game();
  if (!g) return enabledProfileIds(content(), charId, null);
  try {
    getSwitchProfile(g, 0);
  } catch {
    return enabledProfileIds(content(), charId, null); // bank absent: all listed (degraded)
  }
  const gateFn = /** @param {number} id */ (id) => {
    try {
      return getSwitchProfile(g, id) !== 0;
    } catch {
      return false;
    }
  };
  return enabledProfileIds(content(), charId, /** @type {any} */ (gateFn));
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} id
 * @returns {number}
 */
export function hubKeywordSwitch(hub, id) {
  const { game } = hub;
  const g = game();
  if (!g) return 0;
  try {
    const v = getSwitchKeyword(g, id);
    return Number.isInteger(v) ? v : 0;
  } catch {
    return 0;
  }
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} cat
 * @returns {number}
 */
export function hubKeywordAccess(hub, cat) {
  const { game } = hub;
  const g = game();
  if (g && Array.isArray(g.keywordAccessStatus) && Number.isInteger(g.keywordAccessStatus[cat])) {
    return g.keywordAccessStatus[cat] & 0xff;
  }
  return cat === 3 ? 2 : 0;
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} id
 * @returns {number}
 */
export function hubProfileSwitch(hub, id) {
  const { game } = hub;
  const g = game();
  if (!g) return 0;
  try {
    const v = getSwitchProfile(g, id);
    return Number.isInteger(v) ? v : 0;
  } catch {
    return 0;
  }
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} charId
 * @returns {number}
 */
export function hubShowHero(hub, charId) {
  const { game } = hub;
  const g = game();
  const v = g ? g.showHero : undefined;
  if (v === undefined) return 1; // absent bank degrades to shown (normal portraits)
  // GameData_getSwitchShowHero @0x40be8: char 0 is low byte, char 4 is high byte
  if (charId === 0) return v & 0xff;
  if (charId === 4) return (v >> 8) & 0xff;
  return 1;
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {any[]}
 */
export function hubEndCells(hub) {
  const { ctx, content } = hub;
  const c = content();
  const rows = sectionRows(c, 'endings').slice(0, 30);
  const { endings } = liveCounts(ctx.session);
  while (rows.length < 30) rows.push({ title: '', body: '', subject: '' });
  return rows.map((r, id) => ({
    title: r.title, body: r.body, subject: r.subject, open: endingOpenAt(endings, id),
    // EndMenu_drawBg paints through KeywordMenu_drawIcon @0x73788, whose
    // same-room test (signed room == Map_getMapIndex @0x59b64) reads -1 out
    // of game (moveq/subeq @0x5d21c-0x5d220): no shipped room byte (0..41)
    // ever equals it, so hub cells always take the grey arm, never gold.
    sameRoom: c?.keywords?.[id]?.roomIdx === -1,
  }));
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {any[]}
 */
export function hubCharRoster(hub) {
  const { content, game } = hub;
  const c = content();
  const chars = [...(c?.chars ?? [])].sort((a, b) => a.id - b.id);
  const g = game();
  if (!g) return chars; // no session: all listed (degraded, never empty)
  let gate = null;
  try {
    getSwitchListUpChar(g, 0);
    gate = /** @param {number} id */ (id) => {
      try {
        const v = getSwitchListUpChar(g, id);
        return v === 1 || v === 2;
      } catch {
        return false;
      }
    };
  } catch {
    gate = null; // bank absent: all listed (degraded)
  }
  // Enabled-only rows: GameData_getCountEnableChar(1) @0x40a20 OUT OF GAME.
  // The mode-1 gate reads _bInGame (GOT slot 0x1dc → @0xa2d24, ldrb/cmp/beq
  // @0x40aa8-0x40ab4 — the same byte Map_getMapIndex reads), so the title
  // hub always takes the ListUpChar arm over ids 0..8 (cmp r4,#9 @0x40a98)
  // admitting values {1,2} (cmp #1 @0x40a6c / cmp #2 @0x40a74; CharMenu_init
  // lists the return count @0x2fec0, so value-2 rows ARE listed). Cleared
  // CharSwitch rows stay listed while their ListUp latch holds 1/2; catalog
  // id 9+ is never enumerated. A zero bank lists NOTHING (valid native
  // state); unknown chars are unlisted, not greyed.
  if (!gate) return chars;
  return chars.filter((r) => Number.isInteger(r.id) && r.id >= 0 && r.id < CHAR_ROSTER_IDS && gate(r.id));
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {string}
 */
export function hubCurrentDetailBody(hub) {
  const { state, endCells, content, keywordIds, charRoster, profileIds } = hub;
  if (state.detailKind === 'end') {
    const cell = endCells()[state.sel] ?? null;
    return cell ? cell.body : '';
  }
  if (state.detailKind === 'keyword') {
    const c = content();
    const id = keywordIds(state.cat)[state.sel];
    return String(c?.keywordById?.get(id)?.dsc ?? '');
  }
  if (state.detailKind === 'profile') {
    const c = content();
    const roster = charRoster();
    const charId = roster[state.charSel]?.id ?? 0;
    const id = profileIds(charId)[state.sel];
    return String(c?.profileById?.get(id)?.dsc ?? '');
  }
  return '';
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {number}
 */
export function hubDetailPages(hub) {
  const { currentDetailBody } = hub;
  const laid = dscPages({ dsc: currentDetailBody() });
  return Math.max(1, laid.length);
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {any}
 */
export function hubCurrentDetail(hub) {
  const { state, endCells, content, keywordIds, keywordSwitch, charRoster, profileIds, profileSwitch } = hub;
  if (state.detailKind === 'end') {
    const cell = endCells()[state.sel] ?? null;
    if (!cell) return null;
    const sw = cell.open ? 1 : 0;
    return {
      title: cell.title, body: cell.body, subject: cell.subject, sw,
      number: state.sel, kind: 'end',
    };
  }
  if (state.detailKind === 'keyword') {
    const c = content();
    const ids = keywordIds(state.cat);
    const id = ids[state.sel];
    const row = id === undefined ? null : c?.keywordById?.get(id) ?? null;
    if (!row) return null;
    return {
      title: String(row.subject ?? ''), body: String(row.dsc ?? ''), sw: keywordSwitch(id),
      number: state.sel, kind: 'keyword', // drawTitle number = list position (ldrb [element])
    };
  }
  if (state.detailKind === 'profile') {
    const c = content();
    const roster = charRoster();
    const charId = roster[state.charSel]?.id ?? 0;
    const id = profileIds(charId)[state.sel];
    const row = id === undefined ? null : c?.profileById?.get(id) ?? null;
    if (!row) return null;
    return {
      title: String(row.subject ?? ''), body: String(row.dsc ?? ''), sw: profileSwitch(id),
      number: state.sel, kind: 'profile',
    };
  }
  return null;
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {any[]}
 */
export function hubVisibleRows(hub) {
  const { state, mainLabels, endCells, charRoster, content, profileIds, keywordIds, currentDetail } = hub;
  if (state.view === 'main') return mainLabels();
  if (state.view === 'endmenu') return endCells().map(/** @param {any} c @param {number} i */ (c, i) => `#${i} ${c.title}`);
  if (state.view === 'char') return charRoster().map(/** @param {any} r */ (r) => String(r.name ?? ''));
  if (state.view === 'profile') {
    const c = content();
    const roster = charRoster();
    const charId = roster[state.charSel]?.id ?? 0;
    return profileIds(charId).map(/** @param {number} id */ (id) => String(c?.profileById?.get(id)?.subject ?? `#${id}`));
  }
  if (state.view === 'keyword') {
    const c = content();
    return keywordIds(state.cat).map(/** @param {number} id */ (id) => String(c?.keywordById?.get(id)?.subject ?? `#${id}`));
  }
  if (state.view === 'detail') {
    const d = currentDetail();
    return d ? [d.title] : [];
  }
  return [];
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {string}
 */
export function hubCursorTitle(hub) {
  const { state, mainLabels, endCells, content, charRoster, visibleRows } = hub;
  if (state.view === 'main') return mainLabels()[state.cursor] ?? '';
  if (state.view === 'endmenu') {
    const cell = endCells()[state.sel];
    if (!cell) return '';
    // The footer titles locked cells with Text(4,20) — the dataset mirrors
    // what the player reads.
    return cell.open ? cell.title : (hubBankText(content(), 't/T_MAINM', 20) ?? FALLBACK.endLocked);
  }
  if (state.view === 'char') return charRoster()[state.sel]?.name ?? '';
  if (state.view === 'profile' || state.view === 'keyword') {
    return visibleRows()[state.sel] ?? '';
  }
  if (state.view === 'detail') return visibleRows()[0] ?? '';
  return '';
}

/* Detail entry totals (the list element each DscLeftRight steps). */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {number}
 */
export function hubDetailTotal(hub) {
  const { state, keywordIds, charRoster, profileIds } = hub;
  if (state.detailKind === 'end') return ROP2_COLLECTION_ENDMENU.total;
  if (state.detailKind === 'keyword') return keywordIds(state.cat).length;
  if (state.detailKind === 'profile') {
    const roster = charRoster();
    return profileIds(roster[state.charSel]?.id ?? 0).length;
  }
  return 0;
}

/* _keyDscIdx+1 (ItemData_getKeywordImgIdx @0x58f00): -1 = none. */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {number}
 */
export function hubKwImgIdx(hub) {
  const { state, keywordIds, content } = hub;
  if (state.view !== 'detail' || state.detailKind !== 'keyword') return -1;
  const id = keywordIds(state.cat)[state.sel];
  const row = id === undefined ? null : content()?.keywordById?.get(id) ?? null;
  return Number.isInteger(row?.imgIdx) ? row.imgIdx : -1;
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {string}
 */
export function hubHeaderText(hub) {
  const { mainHeading } = hub;
  // The bare Text(4,13) label — describe appends " n/total" ("%s %d%s%d").
  return mainHeading();
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {number}
 */
export function hubHeaderOpen(hub) {
  const { state, ctx } = hub;
  const counts = liveCounts(ctx.session);
  if (state.view === 'endmenu') return counts.endOpen;
  if (state.view === 'char') return counts.profileOpen;
  if (state.view === 'keyword') return counts.keywordOpen;
  return 0;
}
