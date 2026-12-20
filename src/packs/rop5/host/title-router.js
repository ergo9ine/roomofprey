// @ts-check
/**
 * Pack 5 title-lane router helpers: the offline Intro menu policy, the RBB
 * branch summary, Intro hover hit bands, the router pointer/paint bridges,
 * the world-map node model, and the live collection provider.
 */

import { ROP5_DESIGN_SURFACE, rop5WithDesignTransform } from '../render/surface.js';
import { rop5IntroRbbRect } from '../ui/intro-meta.js';
import { paintRoP5RouterStack } from '../render/form-paint.js';
import {
  ROP5_EXTRA_CATEGORY_DEFS,
  buildRouteNodes,
  buildRoP5CollectionState,
  offlineFreshProgress,
} from '../ui/screens.js';
import { ROP5_COLL_SHEETS, rop5CollSheets, rop5ReplayStateForChapter } from './boot.js';

/**
 * [p5-M] Offline Intro menu policy (PORT-PLAN §10: chapter-open answers
 * open, consumables owned): the Intro RBB buttons reach `__Proc_NewGame`
 * (CODE 0x15a108 branch 0x15ada4/0x15af4a) instead of the fresh-menu
 * CostCash IAP popup. A labelled policy constant — the native bytes are
 * server-fed (`NetCB_InitIntro`), never reversed; `b25b` stays 0.
 */
export const ROP5_PLAY_NEWGAME_MENU = Object.freeze({ b234: 1, b235: 0, b25b: 0 });

/** One-line RBB branch summary for `dataset.rop5NewGame`. */
export function rop5BranchSummary(branch) {
  if (!branch || typeof branch !== 'object') return 'none';
  if (branch.kind === 'popup') return `popup:${branch.popup}`;
  if (branch.kind === 'network') return `network:0x${Number(branch.req).toString(16)}:${branch.next?.status ?? '?'}`;
  if (branch.kind === 'replay') {
    if (branch.leg === 'popup') return 'replay:popup';
    const ch = Number.isInteger(branch.chA) && Number.isInteger(branch.chB) ? `${branch.chA}/${branch.chB}` : 'unproven';
    return `replay:run:${ch}`;
  }
  if (branch.closed === true) return 'closed';
  return branch.kind ?? 'none';
}

function introCallRect(call) {
  const r = call?.control ?? call?.rect ?? null;
  if (!r || !Number.isFinite(r.x) || !Number.isFinite(r.y)) return null;
  if (!Number.isFinite(r.w) || !Number.isFinite(r.h)) return null;
  return { x: r.x, y: r.y, w: r.w, h: r.h };
}

function introCancelRect(surface) {
  const w = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : ROP5_DESIGN_SURFACE.width;
  return { x: w - 130, y: 0, w: 130, h: 130 };
}

/**
 * [P5-UI-25] Pointer hover target for the Intro buttons (`RightBottomBtn1/2`
 * and the top-right `CancelBtn`). Only buttons whose draw-list call is live
 * (regs 78/80/97) are eligible; the native touch rows from
 * `rop5IntroRbbRect` are the hover band so the RBB glows never overlap.
 */
export function rop5IntroHoverRegAt(calls, x, y, surface = null) {
  if (!Array.isArray(calls)) return null;
  const live = new Set();
  let cancelRect = null;
  for (const call of calls) {
    const reg = call?.reg;
    if (reg === 78 || reg === 80 || reg === 97) live.add(reg);
    if (reg === 97) cancelRect = introCallRect(call);
  }
  if (live.size === 0) return null;
  const hit = (which) => {
    const r = rop5IntroRbbRect(which, 'touch', surface);
    return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  };
  if (live.has(97)) {
    const r = cancelRect ?? introCancelRect(surface);
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return 97;
  }
  if (live.has(80) && hit(2)) return 80;
  if (live.has(78) && hit(1)) return 78;
  return null;
}

/**
 * [P5-UI-10] Title-lane pointer bridge: while the Intro owns the screen and a
 * router frame (the Escape exit-confirm) is mounted, feed the pointer record
 * to the router BEFORE the title form. Design-space coordinates only.
 */
export function routeRoP5TitlePointer(router, phase, x, y) {
  if (!router || typeof router.feed !== 'function') {
    return Object.freeze({ handled: false, reason: 'no-router' });
  }
  if ((router.stackOf?.()?.length ?? 0) === 0) {
    return Object.freeze({ handled: false, reason: 'no-router-stack' });
  }
  return router.feed(phase, x, y);
}

/**
 * [P5-UI-10] Paint the mounted router stack over the Intro frame in the
 * canonical 960x640 design space (the title painter restores its own
 * transform, so this wrapper re-applies it for the router layer). The
 * session passes its ONE shared art-mount adapter as `assets` (or
 * `opts.artMount`, resolved in form-paint); `assets: null` keeps the
 * wireframe/text-only fallback for structure-only probes.
 */
export function paintRoP5TitleRouterStack(ctx2d, router, assets, opts = {}) {
  if (!ctx2d || !router || (router.stackOf?.()?.length ?? 0) === 0) return 0;
  const surface = opts.surface ?? ROP5_DESIGN_SURFACE;
  let painted = 0;
  rop5WithDesignTransform(ctx2d, surface.width, surface.height, () => {
    painted = paintRoP5RouterStack(ctx2d, router, assets, { ...opts, surface });
  });
  return painted;
}

function routePlayOf(opts) {
  if (opts?.play && typeof opts.play === 'object') return opts.play;
  if (typeof opts?.getPlay === 'function') {
    try { return opts.getPlay() ?? null; } catch { return null; }
  }
  return null;
}

function routeCollectionOf(opts) {
  const play = routePlayOf(opts);
  const sources = [
    play?.collectionOf ? (kind, idx) => play.collectionOf(kind, idx) : null,
    opts?.collectionOf,
    typeof opts?.collection === 'function' ? opts.collection : opts?.collection?.collectionOf,
    opts?.gameSwitch?.getSwitchCollData ? (kind, idx) => opts.gameSwitch.getSwitchCollData(kind, idx) : null,
    opts?.getSwitchCollData,
  ];
  for (const source of sources) {
    if (typeof source === 'function') {
      return (kind, idx) => {
        try { return source(kind, idx); } catch { return 0; }
      };
    }
  }
  return null;
}

function routeChapterCompletion(sheets, collectionOf, chapter) {
  let gained = 0;
  let total = 0;
  for (let kind = 0; kind < 4; kind += 1) {
    let count = 0;
    try { count = sheets.count(kind); } catch { count = 0; }
    for (let idx = 0; idx < count; idx += 1) {
      let entryChapter = -1;
      try { entryChapter = sheets.chapter(kind, idx); } catch { entryChapter = -1; }
      if (entryChapter < 0 || (chapter !== -1 && entryChapter !== chapter)) continue;
      total += 1;
      if (collectionOf(kind, idx) > 0) gained += 1;
    }
  }
  if (total === 0 || gained === 0) return 0;
  const pct = Math.trunc((gained * 100) / total);
  return pct === 0 ? 1 : Math.min(100, pct);
}

function routeCollSheets(tables) {
  try { return rop5CollSheets(tables); } catch { /* expected: partial fixtures may omit a sheet */ }
  const rows = [];
  for (const def of ROP5_COLL_SHEETS) {
    const sh = tables?.sheets?.[def.sheet];
    if (!sh || sh.stride !== def.stride) continue;
    rows.push({ def, sh, dv: new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength) });
  }
  if (!rows.length) return null;
  const rowOf = (kind) => rows.find((row) => row.def.kind === kind) ?? null;
  return {
    count: (kind) => { const row = rowOf(kind); return row ? row.sh.count : 0; },
    cate: (kind, idx) => {
      const row = rowOf(kind);
      return row ? row.dv.getUint8(idx * row.def.stride) : 0;
    },
    chapter: (kind, idx) => {
      const row = rowOf(kind);
      return row ? row.dv.getInt8(idx * row.def.stride + row.def.chapter) : -1;
    },
  };
}

function fillRouteCompletion(tables, collectionOf, completion) {
  const sheets = routeCollSheets(tables);
  if (!sheets) return false;
  completion['-1'] = routeChapterCompletion(sheets, collectionOf, -1);
  for (let ch = 0; ch < 25; ch += 1) {
    completion[ch] = routeChapterCompletion(sheets, collectionOf, ch);
  }
  return true;
}

function routeGsByte(source) {
  if (!source || typeof source.getSwitchByte !== 'function') return null;
  try {
    const value = source.getSwitchByte(0);
    if (Number.isInteger(value) && value >= 0 && value <= 999) return value;
  } catch { return null; }
  return null;
}

function routeChapterFromPlay(play) {
  if (!play) return null;
  if (typeof play.status === 'function') {
    try {
      const status = play.status();
      if (Number.isInteger(status?.chapter) && status.chapter >= 0) return status.chapter;
    } catch { /* expected: foreign play shim may refuse status */ }
  }
  for (const fn of [play.introChapterOf, play.chapterOf]) {
    if (typeof fn !== 'function') continue;
    try {
      const value = fn.call(play);
      if (Number.isInteger(value) && value >= 0) return value;
    } catch { /* expected: foreign play shim may refuse chapter */ }
  }
  if (typeof play.positionOf === 'function') {
    try {
      const value = play.positionOf()?.chapter;
      if (Number.isInteger(value) && value >= 0) return value;
    } catch { /* expected: foreign play shim may refuse position */ }
  }
  return null;
}

function routeCurChapter(opts) {
  if (Number.isInteger(opts?.curChapter)) return opts.curChapter;
  const play = routePlayOf(opts);
  const sources = [opts?.gameSwitch, opts?.gs, opts?.play?.gameSwitch, opts?.play?.gs];
  if (typeof opts?.getGameSwitch === 'function') {
    try { sources.push(opts.getGameSwitch()); } catch { /* expected: optional game switch getter */ }
  }
  sources.push(play?.gameSwitch, play?.gs);
  for (const source of sources) {
    const value = routeGsByte(source);
    if (value !== null) return value;
  }
  for (const getter of [opts?.getSwitchByte, play?.getSwitchByte, play?.gameSwitchByteOf, play?.switchByteOf]) {
    if (typeof getter !== 'function') continue;
    const value = routeGsByte({ getSwitchByte: getter.bind(play) });
    if (value !== null) return value;
  }
  return routeChapterFromPlay(play);
}

/** SET_18 dummy rows (`groupId < 0`, s16@+0) never count as unread. */
function routeCollDummyRows(tables, kind) {
  if (kind !== 3) return null;
  const sheet = tables?.sheets?.SET_18;
  if (!sheet || sheet.stride !== 20) return null;
  try {
    return new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  } catch { return null; }
}

function safeCountCall(fn) {
  try { return fn() > 0; } catch { return false; }
}

/**
 * Form 43 corner unread-badge counts (`GameUtil_UIHandler_UpdateCount`):
 * the collection badge counts gained collection rows over the coll
 * sheets, excluding SET_18 dummy rows (`groupId < 0`); the extra badge
 * counts gained extra rows over the extra category sheets. Explicit
 * `extraCount`/`collectionCount` opts win; a dedicated unread lane
 * (`collectionUnreadOf`/`extraUnreadOf`) overrides the gained lane.
 */
function countBadgeRows(count, isHit, dummyView) {
  let total = 0;
  for (let idx = 0; idx < count; idx += 1) {
    if (!isHit(idx)) continue;
    if (dummyView && dummyView.getInt16(idx * 20, true) < 0) continue;
    total += 1;
  }
  return total;
}

function routeCollectionBadgeCount(tables, opts, collectionOf) {
  if (Number.isFinite(opts?.collectionCount)) return Math.max(0, Math.trunc(opts.collectionCount));
  if (!collectionOf) return null;
  const unreadOf = typeof opts?.collectionUnreadOf === 'function' ? opts.collectionUnreadOf : collectionOf;
  const sheets = routeCollSheets(tables);
  if (!sheets) return null;
  let total = 0;
  for (let kind = 0; kind < 4; kind += 1) {
    let count = 0;
    try { count = sheets.count(kind); } catch { count = 0; }
    total += countBadgeRows(
      count,
      (idx) => safeCountCall(() => unreadOf(kind, idx)),
      routeCollDummyRows(tables, kind),
    );
  }
  return total;
}

function routeExtraBadgeCount(tables, opts) {
  if (Number.isFinite(opts?.extraCount)) return Math.max(0, Math.trunc(opts.extraCount));
  const play = routePlayOf(opts);
  const extraOf = typeof opts?.extraUnreadOf === 'function' ? opts.extraUnreadOf
    : (typeof opts?.extraOf === 'function' ? opts.extraOf : play?.extraOf);
  if (typeof extraOf !== 'function') return null;
  let total = 0;
  for (const def of ROP5_EXTRA_CATEGORY_DEFS) {
    const count = tables?.sheets?.[def.sheet]?.count ?? 0;
    total += countBadgeRows(count, (idx) => safeCountCall(() => extraOf(def.category, idx)), null);
  }
  return total;
}

function routeBadgeCounts(tables, opts, collectionOf) {
  const badges = {};
  const collectionCount = routeCollectionBadgeCount(tables, opts, collectionOf);
  if (collectionCount != null) badges.collectionCount = collectionCount;
  const extraCount = routeExtraBadgeCount(tables, opts);
  if (extraCount != null) badges.extraCount = extraCount;
  return badges;
}

function withRouteBadges(model, badges) {
  if (!model || (badges?.extraCount == null && badges?.collectionCount == null)) return model;
  return {
    ...model,
    ...(badges.extraCount != null ? { extraCount: badges.extraCount } : {}),
    ...(badges.collectionCount != null ? { collectionCount: badges.collectionCount } : {}),
  };
}

function applyExplicitCompletion(completion, explicit) {
  if (!explicit || typeof explicit !== 'object') return;
  for (const [key, value] of Object.entries(explicit)) {
    if (typeof value === 'number' && Number.isFinite(value)) completion[key] = value;
  }
}

/**
 * Replay rows for the chapter Intro replay leg (__Proc_Replay 0x15a9c4):
 * derive from the staged SET_32 row of the current chapter (GS+0 via
 * routeCurChapter), falling back to chapter 0. Returns null when the
 * tables carry no row — the replay branch then refuses by name instead
 * of inventing a film id.
 * @param {any} tables
 * @param {any} [opts]
 * @returns {any}
 */
export function rop5TitleReplayState(tables, opts = {}) {
  const chapter = routeCurChapter(opts) ?? 0;
  return rop5ReplayStateForChapter(tables, chapter);
}

/**
 * [p5-HA] GC-H2/GD-H4: build the world-map node model from the shipped
 * SET_32 SUBCHAPTER + the offline-open chapter policy. Completion comes from
 * the live collection cells via the `GetPercentGainCollByChap` formula and
 * `curChapter` from restored GameSwitch GS+0. A build failure (no SET_32)
 * leaves `route` null instead of guessing.
 * @param {any} tables
 * @returns {any}
 */
export function rop5BuildRouteModel(tables, opts = {}) {
  try {
    const completion = { '-1': 0 };
    for (let i = 0; i < 25; i += 1) completion[i] = 0;
    const explicitCur = routeCurChapter(opts);
    const collectionOf = routeCollectionOf(opts);
    const badges = routeBadgeCounts(tables, opts, collectionOf);
    if (collectionOf && fillRouteCompletion(tables, collectionOf, completion)) {
      applyExplicitCompletion(completion, opts?.completion);
      const cleared = Array.isArray(opts?.cleared) || opts.cleared instanceof Set
        ? [...opts.cleared].filter((ch) => typeof ch === 'number' && Number.isFinite(ch)) : [];
      const curChapter = explicitCur ?? (cleared.length ? Math.min(24, Math.max(...cleared) + 1) : 0);
      return withRouteBadges(buildRouteNodes(tables, offlineFreshProgress({ curChapter, completion })), badges);
    }
    let curChapter = explicitCur ?? 0;
    if (opts?.completion && typeof opts.completion === 'object') {
      applyExplicitCompletion(completion, opts.completion);
      curChapter = explicitCur ?? 0;
    } else if (opts?.cleared && (Array.isArray(opts.cleared) || opts.cleared instanceof Set)) {
      const clearedList = [...opts.cleared].filter((ch) => typeof ch === 'number' && Number.isFinite(ch));
      for (const ch of clearedList) completion[ch] = 100;
      curChapter = explicitCur ?? (clearedList.length ? Math.min(24, Math.max(...clearedList) + 1) : 0);
    } else if (explicitCur !== null) {
      curChapter = explicitCur;
    }
    return withRouteBadges(buildRouteNodes(
      tables,
      offlineFreshProgress({ curChapter, completion }),
    ), badges);
  } catch {
    return null;
  }
}

/**
 * [p5-FA] live collection provider: reads the play loop's own per-category
 * collection counters, so collection screens reflect real progress.
 * @param {any} tables
 * @param {() => any} getPlay
 * @returns {() => any}
 */
export function createRoP5LiveCollectionProvider(tables, getPlay) {
  return () => buildRoP5CollectionState(
    tables,
    (cat, idx) => Boolean(getPlay()?.collectionOf?.(cat, idx) > 0),
  );
}

