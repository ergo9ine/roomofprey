// @ts-check
/**
 * Secondary layer lifecycle: overview presentation, open/close, leaf build.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  advanceOwner,
  buildCharacterRows,
  buildKeywordEnabledIds,
  createCharacterList,
  createHelpMenu,
  createKeywordMenu,
  createMenuOwner,
  createOptionsMenu,
  createQuitMenu,
  restampState,
} from '../../presentation/ui/native-secondary-menu.js';
import {
  overviewFullInitialize,
  overviewKeyboardTabChange,
} from '../../presentation/render/native-menu-overview.js';
import {
  stateOf,
  notifyLane,
  nativeMenuOf,
  packIdOf,
  patchOn,
  firePatch,
  secondaryBucket,
  docOf,
  catalogsOf,
  optionsBucket,
  audioOwnerOf,
  syncChromeLane,
  requestOf,
  requestMenuPaintLane,
  requestTitlePaintLane,
  screenOf,
  menuBucket,
  endSecondaryMountSignal,
} from './shared.js';
import {
  keywordPlanContext,
  secondarySourceIngame,
  sanitizeProfileOptions,
  currentProfileLane,
  unionEndings,
  liveVmEndings,
} from './snapshot.js';

// ---------------------------------------------------------------------------
// Diagnostics and overview presentation ownership
// ---------------------------------------------------------------------------

/**
 * Deduplicated art-failure diagnostic: menu/title ticks recompose every
 * 50ms, so a persisting missing-asset cause notifies once instead of
 * churning the notice sequence every frame.
 * @param {any} c
 * @param {string} message
 * @returns {void}
 */
export function notifyPreflightFailure(c, message) {
  const assets = stateOf(c)?.assets;
  if (assets && assets.lastPreflightFailure === message) return;
  if (assets) assets.lastPreflightFailure = message;
  notifyLane(c, message);
}

/** Reset the overview presentation to first-open Initialize state.
 * @param {any} c
 * @returns {void}
 */
export function resetOverviewPresentation(c) {
  const menu = nativeMenuOf(c);
  if (packIdOf(c) === 1 && menu?.keywordEnabledSlots) {
    // Approved ROP1-B37 (S12-R2-01): the APK retained old-category tail bytes on Initialize; the port resets category to 0 first and clears unused slots.
    if (patchOn(c, 'ROP1-B37')) {
      menu.keywordCategory = 0;
      const context = keywordPlanContext(c);
      const ids = buildKeywordEnabledIds(context.keywordStates, 0, context.catalogs);
      menu.keywordEnabledSlots = Object.freeze(Array.from({ length: 81 }, (_, i) => ids[i] ?? 0));
      firePatch(c, 'ROP1-B37', 'resetOverviewPresentation', { category: 0 });
    }
  }
  secondaryBucket(c).overviewPresentation = overviewFullInitialize();
}

/** Overview keyboard 2/8: initTemp ran on the OLD tab before the move.
 * @param {any} c
 * @param {any} oldTab
 * @returns {void}
 */
export function overviewPresentationOnKeyboardTabChange(c, oldTab) {
  const menu = nativeMenuOf(c);
  // GMenuFrame_initTemp(2) 0x3b138 also resets KeywordMenu's retained category.
  if (packIdOf(c) === 1 && oldTab === 2) menu.keywordCategory = 0;
  const bucket = secondaryBucket(c);
  bucket.overviewPresentation = overviewKeyboardTabChange(bucket.overviewPresentation, oldTab);
}

// ---------------------------------------------------------------------------
// Secondary layer lifecycle (char/keyword/options/quit/help)
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {any}
 */
export function ensureSecondaryLayer(c) {
  const bucket = secondaryBucket(c);
  if (bucket.secondaryLayer) return bucket.secondaryLayer;
  const doc = docOf(c);
  if (!doc || !c?.dom?.frameWrap) return null;
  const layer = doc.createElement('div');
  layer.id = 'secondary-menu-layer';
  layer.hidden = true;
  c.dom.frameWrap.append(layer);
  bucket.secondaryLayer = layer;
  return layer;
}

/** Focus the topmost secondary leaf's first control (keyboard owner).
 * @param {any} c
 * @returns {void}
 */
function focusSecondaryLeaf(c) {
  try {
    const layer = ensureSecondaryLayer(c);
    if (!layer || layer.hidden) return;
    const first = layer.querySelector('button');
    if (first && typeof first.focus === 'function') first.focus();
  } catch {
    /* expected: focus is best-effort */
  }
}

/** Restore focus to the retained title main selection (leaf closed).
 * @param {any} c
 * @returns {void}
 */
export function focusTitleSelection(c) {
  try {
    const title = stateOf(c)?.title;
    if (!title?.titleMenu || !title?.titleMount) return;
    const layer = c?.api?.ensureTitleLayer?.();
    if (!layer || layer.hidden) return;
    const id = c?.api?.selectedControlId?.(title.titleMenu.state);
    const target = (id && layer.querySelector(`button[data-control="${id}"]`))
      || layer.querySelector('button[data-control]');
    if (target && typeof target.focus === 'function') target.focus();
  } catch {
    /* expected: focus is best-effort */
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
export function unmountSecondary(c) {
  const bucket = secondaryBucket(c);
  if (!bucket.secondaryMount) {
    endSecondaryMountSignal(bucket);
    return;
  }
  try {
    bucket.secondaryMount.unmount();
  } catch {
    /* expected: teardown is best-effort */
  }
  endSecondaryMountSignal(bucket);
  bucket.secondaryMount = null;
}

/**
 * @param {any} c
 * @param {any} layer
 * @returns {void}
 */
export function clearSecondaryLayer(c, layer) {
  const bucket = secondaryBucket(c);
  unmountSecondary(c);
  bucket.secondaryMountSig = null;
  try {
    if (typeof layer.replaceChildren === 'function') layer.replaceChildren();
    else while (layer.firstChild) layer.removeChild(layer.firstChild);
  } catch {
    /* expected: teardown is best-effort */
  }
  layer.hidden = true;
}

/** Detach the live secondary owner and clear its layer (no callbacks).
 * @param {any} c
 * @returns {void}
 */
export function closeSecondary(c) {
  const bucket = secondaryBucket(c);
  unmountSecondary(c);
  bucket.secondaryMountSig = null;
  const sec = bucket.secondary;
  // Capture the return route before detaching: a nogame leaf closing
  // back to title-main restores the retained main selection/owner.
  const closingPhase = sec ? sec.phase : null;
  const closingReturn = sec ? sec.returnTo : null;
  if (sec) {
    const menu = nativeMenuOf(c);
    if (packIdOf(c) === 1 && sec.kind === 'keyword' && sec.leaf?.enabledSlots) {
      menu.keywordEnabledSlots = sec.leaf.enabledSlots;
      menu.keywordCategory = sec.leaf.category;
    }
    try {
      sec.owner.detach();
    } catch {
      /* expected: teardown is best-effort */
    }
    bucket.secondary = null;
  }
  const layer = ensureSecondaryLayer(c);
  if (layer) clearSecondaryLayer(c, layer);
  stateOf(c).chrome.lastPanelSig = null;
  if (closingPhase === 'nogame' && closingReturn && closingReturn.type === 'title-main') {
    try {
      stateOf(c).title.titleMount?.refresh?.();
    } catch {
      /* expected: mount refresh is best-effort */
    }
    stateOf(c).title.lastTitleSuspended = false;
    focusTitleSelection(c);
  }
}

/**
 * Build one leaf without installing it (null = native refusal).
 * @param {any} c
 * @param {string} kind
 * @param {string} phase
 * @param {boolean} allowEmptyCharList
 * @returns {any}
 */
function buildSecondaryLeaf(c, kind, phase, allowEmptyCharList) {
  const catalogs = catalogsOf(c);
  if (kind === 'char') {
    const source = secondarySourceIngame(c);
    // Approved ROP1-B114 (S11-02, round 10): the APK overwrites the shared _enAbledCharIdx list with state-1 transfer rows on item-popup open without restoring mode-1 rows after combine/disassemble; the port keeps transfer recipients separate and rebuilds state-1/state-2 character rows cleanly.
    if (patchOn(c, 'ROP1-B114')) firePatch(c, 'ROP1-B114', 'openSecondary.charRows', { states: source.charStates.length });
    const rows = Object.freeze(buildCharacterRows([...source.charStates], catalogs));
    if (rows.length === 0) {
      if (!(allowEmptyCharList && packIdOf(c) === 1)) return null;
      // Native OpenShortMenu key-7 arm (0x3b2a0..0x3b2ac):
      // Initialize(1) then CharMenu_OnMsgOpen(1) with NO count guard,
      // unlike the ordinary select guard (bxle lr @0x3b0f4). The empty
      // leaf mounts inert: nav dead (count<=1 @0x2fa30), OK ignored
      // (count<=0 @0x2fa58), -3/-16 back to the overview (@0x2fa70).
      // selectedIndex -1: no row to underline; pageCount 1 so no
      // scrollbar paints. Input stays inert through the app.js guards
      // (secondaryKey/secondaryRenderPoint).
      return {
        leaf: Object.freeze({
          kind: 'char-list', rows: Object.freeze([]), selectedIndex: -1, page: 0, pageCount: 1,
        }),
        rows,
        ids: null,
      };
    }
    return { leaf: createCharacterList(/** @type {any} */ ({ rows })), rows, ids: null };
  }
  if (kind === 'keyword') {
    const source = secondarySourceIngame(c);
    const menu = nativeMenuOf(c);
    // Approved ROP1-B41 (S12-R4-V01): the APK left raw category 0 unnormalized resetting selection on first drawBg; the port initializes normalized pendingCategory null.
    const pendingCategory = patchOn(c, 'ROP1-B41') ? null : 0;
    const leaf = createKeywordMenu(/** @type {any} */ ({
      keywordStates: [...source.keywordStates],
      catalogs: catalogsOf(c),
      enabledSlots: packIdOf(c) === 1 ? menu?.keywordEnabledSlots : null,
      pendingCategory,
    }));
    if (patchOn(c, 'ROP1-B41')) firePatch(c, 'ROP1-B41', 'openSecondary.keywordCategory', { pendingCategory: null });
    return { leaf, rows: null, ids: leaf.enabledIds };
  }
  if (kind === 'options') {
    const source = phase === 'ingame' ? secondarySourceIngame(c) : {
      options: Object.freeze(sanitizeProfileOptions(c, currentProfileLane(c)?.options)),
      endings: Object.freeze(unionEndings(c, currentProfileLane(c)?.endings, liveVmEndings(c))),
    };
    return {
      leaf: createOptionsMenu(/** @type {any} */ ({ options: [...source.options], endings: [...source.endings], phase })),
      rows: null,
      ids: null,
    };
  }
  if (kind === 'quit') {
    if (phase !== 'ingame') return null;
    return { leaf: createQuitMenu({}), rows: null, ids: null };
  }
  if (kind === 'help') {
    // Approved ROP1-B287 (S08-01): the APK leaves HelpMenu_setText's talk state armed after Help closes; the port does not
    const renderCached = patchOn(c, 'ROP1-B287') && packIdOf(c) === 1;
    const leaf = createHelpMenu({ phase, renderCached });
    if (patchOn(c, 'ROP1-B287')) firePatch(c, 'ROP1-B287', 'openSecondary.help', { renderCached });
    return { leaf, rows: null, ids: null };
  }
  return null;
}

/**
 * @param {any} bgm
 * @returns {boolean}
 */
function hasLiveBgmSelection(bgm) {
  if (!bgm || !bgm.bgmKey || bgm.bgmKey === 'stop') return false;
  if (bgm.ok === true || bgm.pending === true || bgm.held === true) return true;
  if (bgm.nativeRoomPhase === 'playing' || bgm.nativeRoomPhase === 'loaded') return true;
  return Boolean(bgm.nativeRetainedKey);
}

/**
 * @param {any} bgm
 * @param {string} phase
 * @returns {boolean}
 */
function mutedClipStillKept(bgm, phase) {
  if (bgm?.muted !== true) return false;
  if (phase === 'nogame') return true;
  if (bgm.nativeRoomOptionsFreed === true) return false;
  return typeof bgm?.nativeRoomKey === 'string' && bgm.nativeRoomKey.startsWith('bgm:');
}

/** True while a B96-kept clip must survive the Options leaf.
 * @param {any} c
 * @param {string} phase
 * @returns {boolean}
 */
function optionsClipKept(c, phase) {
  // Approved ROP1-B96 (S16-03): OptionMenu_OnMsgOpen 0x5a930 calls
  // res_freeBGMSound 0x5c62c (StopBgmSound 0x5c5e4 + FreeBGMSound 0x5c568),
  // leaving the notebook silent until it closes; pack 1 keeps the live clip
  // playing across Options. When no clip is playing the native free has no
  // observable effect, so the existing sound-manager bookkeeping still runs.
  // Enabled flags, all five options + three ending bytes, master mute,
  // EFF04 and unrelated SFX survive; nothing toggles the persisted BGM OFF.
  if (!patchOn(c, 'ROP1-B96')) return false;
  if (packIdOf(c) !== 1 || optionsBucket(c)?.bgmEnabled !== true) return false;
  try {
    const bgm = audioOwnerOf(c)?.snapshot?.();
    const keep = hasLiveBgmSelection(bgm) || mutedClipStillKept(bgm, phase);
    if (keep) firePatch(c, 'ROP1-B96', 'openSecondary.optionsClip', { phase });
    return keep;
  } catch {
    /* expected: a detached audio owner rejects snapshot reads */
    return false;
  }
}

/**
 * Apply the native Options BGM free (or the Pack-1 kept clip).
 * @param {any} c
 * @param {string} kind
 * @param {string} phase
 * @returns {void}
 */
function applySecondaryOptionsAudio(c, kind, phase) {
  if (kind !== 'options') return;
  const keep = optionsClipKept(c, phase);
  const sec = secondaryBucket(c).secondary;
  // S08-V01: remember whether this Options visit holds a B96-kept clip, so
  // Up/Down navigation does not stop and 0:00-replay it every key press.
  if (sec) sec.optionsKeptClip = keep;
  if (!keep) c?.api?.stopBgmPlayback?.({ nativeFree: true });
}

/**
 * @param {any} c
 * @param {string} phase
 * @returns {void}
 */
function finishSecondaryOpen(c, phase) {
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  const token = requestOf(c);
  if (phase === 'ingame') requestMenuPaintLane(c, token);
  else requestTitlePaintLane(c, token);
  if (phase !== 'nogame') return;
  // Topmost secondary owns input now: suspend the underlying title
  // stage (inert + no key handling) and transfer keyboard focus to
  // the leaf, so background main selection stays retained and no
  // background row can fire beneath the leaf.
  try {
    stateOf(c).title.titleMount?.refresh?.();
  } catch {
    /* expected: mount refresh is best-effort */
  }
  stateOf(c).title.lastTitleSuspended = true;
  focusSecondaryLeaf(c);
}

/**
 * Open one secondary leaf. Ingame leaves require the open notebook;
 * no-game leaves (title options/help) require the title screen.
 * allowEmptyCharList is the pending-choice shortcut entry only (Pack 1).
 * @param {any} c
 * @param {string} kind
 * @param {{ phase?: string, returnTo?: any, allowEmptyCharList?: boolean }} [options]
 * @returns {boolean}
 */
export function openSecondary(c, kind, { phase = 'ingame', returnTo = null, allowEmptyCharList = false } = {}) {
  if (!catalogsOf(c)) {
    notifyLane(c, '자료를 불러오는 중입니다. 잠시 후 다시 시도해 주세요.');
    return false;
  }
  if (phase === 'ingame') {
    if (!nativeMenuOf(c)?.isOpen()) return false;
  } else if (screenOf(c) !== 'title') {
    return false;
  }
  closeSecondary(c);
  const owner = createMenuOwner(`secondary-${kind}`);
  try {
    const built = buildSecondaryLeaf(c, kind, phase, allowEmptyCharList);
    if (!built) {
      owner.detach();
      return false;
    }
    advanceOwner(owner);
    const leaf = restampState(built.leaf, owner);
    if (phase === 'ingame') menuBucket(c).pendingOverviewMenuPoint = null; // successful OnMsgOpen -> ElementPointXY
    secondaryBucket(c).secondary = {
      kind,
      owner,
      phase,
      returnTo: returnTo ?? { type: phase === 'ingame' ? 'overview' : 'title-main' },
      leaf,
      detail: null,
      rows: built.rows,
      ids: built.ids,
    };
  } catch (error) {
    try {
      owner.detach();
    } catch {
      /* expected: owner detach is best-effort */
    }
    notifyLane(c, `보조 메뉴를 열 수 없습니다: ${(/** @type {any} */ (error)).message}`);
    return false;
  }
  applySecondaryOptionsAudio(c, kind, phase);
  finishSecondaryOpen(c, phase);
  return true;
}

/** Current secondary signature for chrome/panel sync + mount caching.
 * @param {any} sec
 * @returns {any}
 */
export function secondarySignatureOf(sec) {
  if (!sec) return null;
  const leaf = sec.leaf;
  return JSON.stringify({
    kind: sec.kind,
    phase: sec.phase,
    sel: leaf?.selectedIndex ?? leaf?.selectedRow ?? null,
    page: leaf?.page ?? null,
    cat: leaf?.category ?? null,
    topic: leaf?.topic ?? null,
    detail: sec.detail ? `${sec.detail.kind}:${sec.detail.row ?? sec.detail.id}` : null,
    rev: leaf?.ownerRevision ?? null,
  });
}
