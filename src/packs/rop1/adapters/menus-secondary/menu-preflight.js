// @ts-check
/**
 * Menu composition preflight (assets resolved; no visible pixels).
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  getItemDsc,
  getItemName,
  getProfileName,
  getProfileSex,
  getProfileSkill,
  getUiText,
} from '../../../../resources/catalogs.js';
import {
  directionParts,
} from '../../../../resources/sprites.js';
import {
  describeNativeMenuDraw,
  validateNativeMenuAssets,
} from '../../presentation/render/native-menu.js';
import {
  describeCommonNoticeDraw,
} from '../../presentation/render/native-common-notice.js';
import {
  describeAcquisitionDraw,
} from '../../presentation/ui/native-acquisition.js';
import {
  buildCharacterRows,
} from '../../presentation/ui/native-secondary-menu.js';
import {
  buildCharacterOverviewOps,
  buildKeywordOverviewOps,
  buildOptionsOverviewOps,
  validateOverviewArt,
} from '../../presentation/render/native-menu-overview.js';
import {
  stateOf,
  catalogsOf,
  menuBucket,
  acquireBucket,
  secondaryBucket,
  sessionOf,
  lastSnapOf,
  nativeMenuOf,
} from './shared.js';
import {
  loadMenuImagesBounded,
} from './pure-decisions.js';
import {
  childItemsOf,
  menuUiText,
  menuRecipients,
  decodePacked2,
  menuTransferDisabled,
  sanitizeProfileOptions,
  currentProfileLane,
  secondaryRtcm,
} from './snapshot.js';
import {
  notifyPreflightFailure,
} from './leaf-lifecycle.js';
import {
  prepareSecondaryOverlay,
} from './overlay-prepare.js';
import {
  overviewMenuOwnsPoint,
  overviewPointPaintTab,
  charSelOwnsPoint,
} from './menu-points.js';

// ---------------------------------------------------------------------------
// Menu composition preflight (assets resolved; no visible pixels)
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {{ safeGroup: (name: string) => any, loadUrls: (items: any) => Promise<any> }}
 */
function resolveNativeMenuAssets(c) {
  const safeGroup = /** @param {any} name @returns {any} */ (name) => {
    try { return childItemsOf(c, name); } catch { return null; }
  };
  const loadUrls = /** @param {any} items @returns {any} */ (items) => loadMenuImagesBounded(items, item => c.renderer.loadImage(item.url, item.format), undefined, c?.sessionSignal ?? null);
  return { safeGroup, loadUrls };
}

/**
 * @param {any} c
 * @param {any} safeGroup
 * @param {any} loadUrls
 * @returns {Promise<any>}
 */
async function loadNativeMenuGroups(c, safeGroup, loadUrls) {
  const [rmgmItems, rmniItems, rmntItems, rmiItems, rmgcItems, rpt1Items, rmnoItems] = [
    safeGroup('p/RMGM'), safeGroup('p/RMNI'), safeGroup('p/RMNT'),
    safeGroup('p/RMI'), safeGroup('p/RMGC'), safeGroup('c/RPT1'), safeGroup('s/RMNO'),
  ];
  let noteParts = null;
  try {
    const def = stateOf(c)?.assets?.sprites?.get?.('s/RCNO') ?? null;
    if (def) noteParts = directionParts(def, 0, 0, 1);
  } catch {
    /* expected: a missing sprite definition leaves the note unpaired */
    noteParts = null;
  }
  // The only real pending interval in the composition lives in awaits
  // like this one. Visible pixels are untouched throughout: the prior
  // complete frame stays presented until commitMenuComposition runs.
  const [rmgm, rmni, rmnt, rmi, rmgc, rpt1, noteImages] = await Promise.all([
    loadUrls(rmgmItems), loadUrls(rmniItems), loadUrls(rmntItems),
    loadUrls(rmiItems), loadUrls(rmgcItems), loadUrls(rpt1Items), loadUrls(rmnoItems),
  ]);
  return { rmgm, rmni, rmnt, rmi, rmgc, rpt1, noteImages, noteParts };
}

/**
 * @param {any} c
 * @param {Array<any>} entries
 * @param {any} rmgc
 * @returns {Array<any>}
 */
function decorateTransferEntries(c, entries, rmgc) {
  return entries.map((entry) => {
    let sexArt = null;
    try {
      const sex = getProfileSex(catalogsOf(c), entry.profile);
      const child = entry.state === 2 ? sex + 6 : sex;
      sexArt = Array.isArray(rmgc) ? rmgc[child] ?? null : null;
    } catch {
      /* expected: catalogs may lack a profile row */
      sexArt = null;
    }
    let skill = '';
    try { skill = getProfileSkill(catalogsOf(c), entry.profile); } catch { skill = ''; }
    return { ...entry, skill, sexArt };
  });
}

/**
 * @param {any} c
 * @param {any} now
 * @returns {any}
 */
function menuDrawTexts(c, now) {
  void now;
  return {
    uiText: /** @param {any} id @returns {any} */ (id) => menuUiText(c, id, ''),
    itemName: /** @param {any} type @returns {any} */ (type) => { try { return getItemName(catalogsOf(c), type); } catch { return ''; } },
    itemDsc: /** @param {any} type @returns {any} */ (type) => { try { return getItemDsc(catalogsOf(c), type); } catch { return ''; } },
    // Approved ROP1-B335 (S11-R30-03): the APK serves t/RTGM 5 '빈슬롯' verbatim in the empty-slot detail (drawDscBox 0x4adfc); the port serves '빈 슬롯' via getUiText and falls back to it.
    emptySlot: menuUiText(c, 5, '빈 슬롯'),
    // Approved ROP1-B381 (S08-02): the APK serves RTGM 6 '아이템가방' verbatim (drawDscBox 0x4add8); the port serves '아이템 가방' via getUiText and here in the fallback.
    bagName: menuUiText(c, 6, '아이템 가방'),
    profileName: /** @param {any} profile @returns {any} */ (profile) => { try { return getProfileName(catalogsOf(c), profile); } catch { return ''; } },
  };
}

/**
 * Build the base ops/texts and capture commit identity.
 * @param {any} c
 * @param {any} now
 * @param {any} loaded
 * @returns {any}
 */
function buildPreparedMenu(c, now, loaded) {
  const menuState = menuBucket(c);
  const acquire = acquireBucket(c);
  const secondaryAt = secondaryBucket(c).secondary;
  const overviewPoint = overviewMenuOwnsPoint(c) ? menuState.pendingOverviewMenuPoint : null;
  const overviewPaintTab = overviewPointPaintTab(c, now, overviewPoint);
  let list;
  let charSelCancelEntries = null;
  let ops;
  let texts;
  try {
    list = decorateTransferEntries(c, menuRecipients(c), loaded.rmgc);
    if (charSelOwnsPoint(c)) {
      // CharSel raw Cancel or a tab switch runs CharMenu_init(1,0) inside drawBg:
      // its entered callback paints the rebuilt state1+2 list this call.
      const liveSnap = sessionOf(c) && !stateOf(c).session.halt ? sessionOf(c).snapshot() : lastSnapOf(c);
      charSelCancelEntries = decorateTransferEntries(c, /** @type {any} */ (buildCharacterRows(decodePacked2(liveSnap?.switches?.char, 25), catalogsOf(c))), loaded.rmgc);
    }
    // Explicit active-secondary presentation: the live secondary
    // owner (leaf or detail) suppresses overview content in the base
    // notebook without mutating logical menu.tab/menu.leaf.
    const activeSecondary = secondaryAt && secondaryAt.phase === 'ingame'
      ? { kind: secondaryAt.kind ?? null }
      : null;
    const transferOpen = menuState.transferDraft !== null;
    ops = describeNativeMenuDraw({
      ...now,
      transferOpen,
      transferList: list,
      transferDisabled: menuTransferDisabled(c),
      mergeFirst: menuState.armedCombineSlot,
    }, lastSnapOf(c), catalogsOf(c), {
      transferOpen,
      transferList: list,
      transferDisabled: menuTransferDisabled(c),
      mergeFirst: menuState.armedCombineSlot,
      activeSecondary,
    });
    texts = menuDrawTexts(c, now);
    validateNativeMenuAssets(ops, {
      noteImages: loaded.noteImages,
      noteParts: loaded.noteParts,
      rmgm: loaded.rmgm,
      rmni: loaded.rmni,
      rmnt: loaded.rmnt,
      rmi: loaded.rmi,
      rmgc: loaded.rmgc,
      rpt1: loaded.rpt1,
      transferEntries: list,
    });
    if (charSelCancelEntries !== null) {
      const cancelOps = describeNativeMenuDraw({ ...now, transferPage: 0, transferSel: 0 },
        lastSnapOf(c), catalogsOf(c), { transferOpen: true, transferList: charSelCancelEntries });
      validateNativeMenuAssets(cancelOps, {
        noteImages: loaded.noteImages,
        noteParts: loaded.noteParts,
        rmgm: loaded.rmgm,
        rmni: loaded.rmni,
        rmnt: loaded.rmnt,
        rmi: loaded.rmi,
        rmgc: loaded.rmgc,
        rpt1: loaded.rpt1,
        transferEntries: charSelCancelEntries,
      });
    }
  } catch (error) {
    // Required-art backstop: clear diagnostic, no painted claim, no
    // visible change; the previous complete frame stands and the next
    // menu transition retries (rejected fetches are evicted, so the
    // retry genuinely re-requests).
    notifyPreflightFailure(c, `수첩 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
  return {
    status: 'ready',
    prepared: {
      epoch: now.epoch,
      rev: now.rev,
      tab: now.tab,
      ops,
      texts,
      assets: {
        noteImages: loaded.noteImages,
        noteParts: loaded.noteParts,
        rmgm: loaded.rmgm,
        rmni: loaded.rmni,
        rmnt: loaded.rmnt,
        rmi: loaded.rmi,
        rmgc: loaded.rmgc,
        rpt1: loaded.rpt1,
        transferEntries: list,
        charSelCancelEntries,
      },
      acquire: null,
      secondaryPre: null,
      notice: null,
      acquireGen: acquire.menuAcquireGen,
      acquireHead: acquire.menuAcquireQueue.length > 0 ? acquire.menuAcquireQueue[0].itemId : null,
      secondary: secondaryAt,
      overview: null,
      overviewPaintTab,
      overviewPoint,
    },
  };
}

/**
 * @param {any} c
 * @param {any} model
 * @returns {Promise<any>}
 */
async function resolveAcquisitionArt(c, model) {
  if (!model || model.kind !== 'native-acquisition') {
    throw new Error('획득 알림 원본 자료가 없습니다: 모델이 없습니다.');
  }
  const need = model.type === 1
    ? { group: 'p/_IMG_G_UI', child: 0, label: 'p/_IMG_G_UI' }
    : model.type === 2
      ? { group: 'p/RMKW', child: 0, label: 'p/RMKW' }
      : { group: 'p/RMI', child: model.itemId, label: 'p/RMI' };
  let iconItems = null;
  let rmgcItems = null;
  try {
    iconItems = childItemsOf(c, need.group);
    rmgcItems = childItemsOf(c, 'p/RMGC');
  } catch {
    throw new Error(`${need.label}·p/RMGC 원본 자료가 없습니다.`);
  }
  const iconItem = Array.isArray(iconItems) ? iconItems[need.child] ?? null : null;
  const arrowItem = Array.isArray(rmgcItems) ? rmgcItems[4] ?? null : null;
  if (!iconItem || !arrowItem) throw new Error(`${need.label}·p/RMGC 원본 자료가 없습니다.`);
  const [icon, arrow] = await Promise.all([
    c.renderer.loadImage(iconItem.url, iconItem.format),
    c.renderer.loadImage(arrowItem.url, arrowItem.format),
  ]);
  if (icon === null || icon === undefined || arrow === null || arrow === undefined) {
    throw new Error(`${need.label}·p/RMGC 원본 자료가 없습니다.`);
  }
  if (model.type === 1) {
    const gameUi = [];
    gameUi[0] = icon;
    const rmgc = [];
    rmgc[4] = arrow;
    return { gameUi, rmgc };
  }
  if (model.type === 2) {
    const rmkw = [];
    rmkw[0] = icon;
    const rmgc = [];
    rmgc[4] = arrow;
    return { rmkw, rmgc };
  }
  const rmi = [];
  rmi[model.itemId] = icon;
  const rmgc = [];
  rmgc[4] = arrow;
  return { rmi, rmgc };
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} prepared
 * @returns {Promise<any>}
 */
async function resolveAcquirePreflight(c, token, prepared) {
  const acquire = acquireBucket(c);
  if (prepared.acquireHead === null || !catalogsOf(c)) return { status: 'ready', acquire: null };
  let model = null;
  try {
    model = describeAcquisitionDraw({
      type: 0,
      itemId: prepared.acquireHead,
      name: getItemName(catalogsOf(c), prepared.acquireHead),
      common: getUiText(catalogsOf(c), 26),
    });
  } catch (error) {
    notifyPreflightFailure(c, `획득 알림 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
  if (!model) return { status: 'ready', acquire: null };
  try {
    const assets = await resolveAcquisitionArt(c, model);
    if (!c?.gate?.isCurrent(token)) return { status: 'stale' };
    if (prepared.acquireGen !== acquire.menuAcquireGen) return { status: 'stale' };
    if (acquire.menuAcquireQueue.length === 0 || acquire.menuAcquireQueue[0].itemId !== prepared.acquireHead) {
      return { status: 'stale' };
    }
    if (!nativeMenuOf(c)?.isOpen()) return { status: 'stale' };
    return { status: 'ready', acquire: { model, assets, gen: prepared.acquireGen, item: prepared.acquireHead } };
  } catch (error) {
    notifyPreflightFailure(c, `획득 알림 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
}

/**
 * Build one overview preview model for the visible tab.
 * @param {any} c
 * @param {number} tab
 * @param {any} liveSnap
 * @returns {any}
 */
function overviewPreviewForTab(c, tab, liveSnap) {
  if (tab === 1) {
    const charStates = decodePacked2(liveSnap?.switches?.char, 25);
    // Approved ROP1-B114 (S11-02, round 10): the APK overwrites the shared _enAbledCharIdx list with state-1 transfer rows on item-popup open without restoring mode-1 rows after combine/disassemble; the port keeps transfer recipients separate and rebuilds state-1/state-2 character rows cleanly.
    const rows = buildCharacterRows(charStates, catalogsOf(c));
    return buildCharacterOverviewOps(/** @type {any} */ ({
      rows,
      selectedIndex: secondaryBucket(c).overviewPresentation.char.selectedIndex,
    }));
  }
  if (tab === 2) {
    const overview = secondaryBucket(c).overviewPresentation.keyword;
    const keywordStates = decodePacked2(liveSnap?.switches?.keywords, 80);
    return buildKeywordOverviewOps(/** @type {any} */ ({
      keywordStates,
      catalogs: catalogsOf(c),
      category: overview.category,
      selectedIndex: overview.selectedIndex,
      enabledIds: overview.enabledIds,
      pendingCategory: overview.pendingCategory,
      enabledSlots: overview.enabledSlots,
    }));
  }
  const values = sanitizeProfileOptions(c, currentProfileLane(c)?.options);
  return buildOptionsOverviewOps(/** @type {any} */ ({ values, rtcmTexts: secondaryRtcm(), phase: 'ingame' }));
}

/**
 * Recheck ownership after the tab-2 gallery await.
 * @param {any} c
 * @param {number} token
 * @param {any} menuSnap
 * @param {any} now
 * @param {any} prepared
 * @returns {string | null}
 */
function overviewPreflightRecheck(c, token, menuSnap, now, prepared) {
  if (!c?.gate?.isCurrent(token)) return 'stale';
  if (prepared.acquireGen !== acquireBucket(c).menuAcquireGen) return 'stale';
  if (secondaryBucket(c).secondary !== prepared.secondary) return 'stale';
  const moved = nativeMenuOf(c).snapshot();
  if (!moved.open || moved.epoch !== menuSnap.epoch) return 'stale';
  if (moved.rev !== now.rev || moved.tab !== now.tab) return 'retry';
  return null;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} menuSnap
 * @param {any} now
 * @param {any} prepared
 * @param {any} loaded
 * @returns {Promise<any>}
 */
async function resolveOverviewPreflight(c, token, menuSnap, now, prepared, loaded) {
  const tab = prepared.overviewPaintTab;
  const hasPreview = (tab === 1 || tab === 2 || tab === 3) && !now.leaf;
  if (prepared.secondary || !hasPreview) return { status: 'ready', overview: null };
  try {
    if (!catalogsOf(c)) throw new Error('수첩 미리보기 자료가 없습니다: catalogs');
    const liveSnap = sessionOf(c) && !stateOf(c).session.halt ? sessionOf(c).snapshot() : lastSnapOf(c);
    const preview = overviewPreviewForTab(c, tab, liveSnap);
    let rmkw = null;
    if (tab === 2) {
      rmkw = await loadMenuImagesBounded(childItemsOf(c, 'p/RMKW') ?? [], item => c.renderer.loadImage(item.url, item.format), undefined, c?.sessionSignal ?? null);
      const failure = overviewPreflightRecheck(c, token, menuSnap, now, prepared);
      if (failure) return { status: failure };
    }
    const groups = {
      'p/RMGC': loaded.rmgc, 'p/RMKW': rmkw ?? [], 'p/RMGM': loaded.rmgm, 'c/RPT1': loaded.rpt1, rpt1: loaded.rpt1,
    };
    validateOverviewArt(preview, groups, { hasFont: Boolean(c.renderer?.font) });
    return { status: 'ready', overview: { preview, groups } };
  } catch (error) {
    if (error && /stale/i.test(String((/** @type {any} */ (error)).message ?? ''))) return { status: 'stale' };
    notifyPreflightFailure(c, `수첩 미리보기 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
}

/**
 * @param {any} c
 * @param {any} now
 * @returns {any}
 */
function resolveNoticePreflight(c, now) {
  if (!now.notice) return { status: 'ready', notice: null };
  try {
    const notice = describeCommonNoticeDraw({ text: now.notice, width: now.noticeWidth });
    if (!c.renderer?.font) throw new Error('native common notice: recovered bitmap font required');
    return { status: 'ready', notice };
  } catch (error) {
    notifyPreflightFailure(c, `알림 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} menuSnap
 * @param {any} now
 * @param {any} prepared
 * @param {any} loaded
 * @returns {Promise<any>}
 */
async function resolvePreparedExtras(c, token, menuSnap, now, prepared, loaded) {
  const acquire = await resolveAcquirePreflight(c, token, prepared);
  if (acquire.status !== 'ready') return acquire;
  let secondaryPre = null;
  if (prepared.secondary) {
    if (secondaryBucket(c).secondary !== prepared.secondary) return { status: 'stale' };
    secondaryPre = await prepareSecondaryOverlay(c);
    if (secondaryPre.status !== 'ready' && secondaryPre.status !== 'skipped') return secondaryPre;
    if (secondaryBucket(c).secondary !== prepared.secondary) return { status: 'stale' };
  }
  const overview = await resolveOverviewPreflight(c, token, menuSnap, now, prepared, loaded);
  if (overview.status !== 'ready') return overview;
  const notice = resolveNoticePreflight(c, now);
  if (notice.status !== 'ready') return notice;
  // A raw point does not bump the logical menu revision. Do not let a
  // replacement during asset awaits consume an unprepared tab.
  const livePoint = overviewMenuOwnsPoint(c) ? menuBucket(c).pendingOverviewMenuPoint : null;
  if (livePoint !== prepared.overviewPoint) return { status: 'retry' };
  return {
    status: 'ready',
    prepared: {
      ...prepared,
      acquire: acquire.acquire,
      secondaryPre,
      notice: notice.notice,
      overview: overview.overview,
    },
  };
}

/**
 * One latest-revision preflight attempt.
 * @param {any} c
 * @param {number} token
 * @param {any} menuSnap
 * @returns {Promise<any>}
 */
async function preflightMenuAttempt(c, token, menuSnap) {
  if (!c?.gate?.isCurrent(token)) return { status: 'stale' };
  const live = nativeMenuOf(c).snapshot();
  if (!live.open || live.epoch !== menuSnap.epoch) return { status: 'stale' };
  const { safeGroup, loadUrls } = resolveNativeMenuAssets(c);
  const loaded = await loadNativeMenuGroups(c, safeGroup, loadUrls);
  if (!c?.gate?.isCurrent(token)) return { status: 'stale' };
  const now = nativeMenuOf(c).snapshot();
  if (!now.open || now.epoch !== menuSnap.epoch) return { status: 'stale' };
  if (now.rev !== live.rev || now.tab !== live.tab) return { status: 'retry' };
  const built = buildPreparedMenu(c, now, loaded);
  if (built.status !== 'ready') return built;
  const extra = await resolvePreparedExtras(c, token, menuSnap, now, built.prepared, loaded);
  if (extra.status === 'retry') return { status: 'retry' };
  if (extra.status !== 'ready') return extra;
  if (!c?.gate?.isCurrent(token)) return { status: 'stale' };
  const moved = nativeMenuOf(c).snapshot();
  if (!moved.open || moved.epoch !== menuSnap.epoch) return { status: 'stale' };
  if (moved.rev !== now.rev || moved.tab !== now.tab) return { status: 'retry' };
  stateOf(c).assets.lastPreflightFailure = null;
  return { status: 'ready', prepared: extra.prepared };
}

/**
 * Prepare the full menu composition WITHOUT touching visible pixels.
 * @param {any} c
 * @param {number} token
 * @param {any} menuSnap
 * @returns {Promise<any>}
 */
export async function preflightMenuComposition(c, token, menuSnap) {
  if (!menuSnap?.open) return { status: 'skipped' };
  // Latest-revision barrier: resolve assets, then commit only the newest
  // revision of the current epoch.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const out = await preflightMenuAttempt(c, token, menuSnap);
    if (out.status === 'retry') continue;
    return out;
  }
  return { status: 'superseded' };
}
