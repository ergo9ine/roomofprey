// @ts-check
/**
 * Secondary render point, plans and staged options touch.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  choiceTabAvailable,
} from '../../presentation/ui/native-menu.js';
import {
  advanceOwner,
  characterListTouch,
  helpRenderCached,
  helpTouch,
  keywordTouch,
  optionsTouch,
  quitTouch,
  restampState,
} from '../../presentation/ui/native-secondary-menu.js';
import {
  characterDetailPlan,
  characterListPlan,
  helpPlan,
  keywordDetailComposedPlan,
  keywordDetailPlan,
  keywordMenuPlan,
  optionsPlan,
  quitMenuPlan,
} from '../../presentation/render/native-secondary-menu.js';
import {
  stateOf,
  packIdOf,
  nativeMenuOf,
  patchOn,
  secondaryBucket,
  firePatch,
  syncChromeLane,
  sessionOf,
  MENU_LANES,
} from './shared.js';
import {
  keywordPlanContext,
  secondaryRtcm,
  quitRowLabels,
} from './snapshot.js';
import {
  leafTabAt,
  secondaryTabIconTo,
} from './secondary-routing.js';
import {
  runSecondaryEffect,
} from './secondary-effects.js';

// ---------------------------------------------------------------------------
// Secondary render point, plans and overlay preparation
// ---------------------------------------------------------------------------

/**
 * Quit-specific retained-point results (save phase / DONE ack).
 * @param {any} c
 * @param {any} target
 * @param {any} point
 * @param {boolean} hasPoint
 * @returns {any}
 */
function quitRenderPointResult(c, target, point, hasPoint) {
  // Quit's checkTouchPoint first consumes input through KeyPressForSave.
  // A key may have started saving after this point was queued.
  if (target.kind === 'quit' && stateOf(c).quicksave?.pendingNativeQuitSave?.phase > 1) {
    return { target, point, leaf: target.leaf, result: { state: target.leaf, effect: null } };
  }
  // QuitMenu_checkTouchPoint 0x5ba74 acknowledges step1 before checking
  // coordinates, including a point retained while ProcessSave was step2.
  if (packIdOf(c) === 1 && target.kind === 'quit' && hasPoint && point.x >= 0
    && nativeMenuOf(c).snapshot().noticeKind === 'save-done') {
    return {
      target,
      point,
      leaf: target.leaf,
      result: { state: target.leaf, effect: { type: 'quit-save-ack' } },
    };
  }
  return null;
}

/**
 * @param {any} c
 * @param {any} target
 * @param {any} point
 * @param {boolean} cachedHelp
 * @returns {any}
 */
function resolveSecondaryTouchResult(c, target, point, cachedHelp) {
  const packId = packIdOf(c);
  if (cachedHelp) return helpTouch(target.leaf, point.x, point.y, { packId });
  if (target.kind === 'char') {
    const result = characterListTouch(target.leaf, point.x, point.y, {
      packId: patchOn(c, 'ROP1-B215') ? packId : null,
    });
    if (packIdOf(c) === 1 && target.leaf.rows.length === 0 && result.state !== target.leaf) {
      // Empty shortcut leaf: no selection exists, so only the same-state
      // cancel close survives; scrollbar halves stay inert instead of
      // moving a nonexistent selection (native nav is dead at count<=1,
      // CharMenu_KeyPressed @0x2fa30).
      return { state: target.leaf, effect: null };
    }
    return result;
  }
  if (target.kind === 'keyword') return keywordTouch(target.leaf, point.x, point.y, keywordPlanContext(c));
  if (target.kind === 'options') {
    return optionsTouch(target.leaf, point.x, point.y, { packId: patchOn(c, 'ROP1-B220') ? packId : null });
  }
  return quitTouch(target.leaf, point.x, point.y);
}

/**
 * Project a pending raw keyword category onto its retiring frame.
 * @param {any} c
 * @param {any} target
 * @param {any} result
 * @returns {{ result: any, keywordSource: any }}
 */
function projectKeywordRenderState(c, target, result) {
  if (packIdOf(c) !== 1 || target.kind !== 'keyword' || result.state.pendingCategory == null) {
    return { result, keywordSource: null };
  }
  // Render processes a touch against the old menu before drawBg rebuilds it.
  const keywordSource = result.state;
  const context = keywordPlanContext(c);
  // KeywordDscMenu_OnMsgOpen 0x4bde4 marks read before drawBg's init(0).
  // Project that ordering here; the live bank still waits for present.
  if (result.effect?.type === 'open-keyword-detail' && result.effect.markRead === true) {
    context.keywordStates[result.effect.id] = 3;
  }
  return { result: { ...result, state: (/** @type {any} */ (keywordMenuPlan(result.state, context))).renderState }, keywordSource };
}

/**
 * @param {any} c
 * @param {any} target
 * @returns {boolean}
 */
function renderPointPendingKeyword(c, target) {
  return packIdOf(c) === 1 && target.kind === 'keyword' && target.leaf.pendingCategory != null;
}

/**
 * @param {any} target
 * @param {any} point
 * @param {boolean} renderList
 * @param {boolean} cachedHelp
 * @returns {boolean}
 */
function renderPointHasPoint(target, point, renderList, cachedHelp) {
  if (!point) return false;
  if (renderList && target.detail) return false;
  if (cachedHelp || renderList) return point.x >= 0;
  return true;
}

/**
 * @param {any} c
 * @param {any} target
 * @param {number} tab
 * @param {any} menu
 * @returns {boolean}
 */
function shouldResetOptionsRetire(c, target, tab, menu) {
  if (packIdOf(c) !== 1 || target.kind !== 'options' || tab < 0) return false;
  if (tab === menu.snapshot().tab) return false;
  return choiceTabAvailable(menu.snapshot(), tab);
}

/** Read the point's prospective state without consuming it during preflight.
 * @param {any} c
 * @returns {any}
 */
export function secondaryRenderPoint(c) {
  const target = secondaryBucket(c).secondary;
  const point = target?.renderPoint;
  if (!target || !target.owner.isLive()) return null;
  // Detail Render does not consume the retained list point. Keyboard OK
  // installs AnyPointOK, which preserves it until the list is reinstalled.
  const renderList = target.kind === 'char' || target.kind === 'keyword';
  const pendingKeyword = renderPointPendingKeyword(c, target);
  if (renderList && target.detail && !pendingKeyword) return null;
  const cachedHelp = target.kind === 'help' && target.leaf.renderCached === true;
  // Help resolves its text cache on every Render, even without a touch.
  // isTouchState accepts x=0, while a negative point remains unconsumed.
  const hasPoint = renderPointHasPoint(target, point, renderList, cachedHelp);
  if (!hasPoint && !cachedHelp && !pendingKeyword) return null;
  const quit = quitRenderPointResult(c, target, point, hasPoint);
  if (quit) return quit;
  const menu = nativeMenuOf(c);
  const tab = hasPoint && target.phase === 'ingame' ? leafTabAt(c, point.x, point.y) : -1;
  let result = { state: target.leaf, effect: null };
  // OptionMenu_drawBg checks the tab before drawing its rows (0x5aed4).
  // A changed tab runs Initialize -> OptionMenu_init (0x3b22c/0x5b4ac),
  // resetting the retiring body's selection after its old base was drawn.
  if (shouldResetOptionsRetire(c, target, tab, menu)) {
    result.state = Object.freeze({ ...target.leaf, selectedRow: 0 });
  }
  // Approved ROP1-B38 (S12-R2-02): the APK reinitialized selection on the retiring frame; the port preserves the retiring leaf state until the new tab mounts.
  if (tab >= 0 && patchOn(c, 'ROP1-B38')) {
    firePatch(c, 'ROP1-B38', 'secondaryRenderPoint.retireTab', { tab, kind: target.kind });
  }
  if (hasPoint && tab < 0) result = resolveSecondaryTouchResult(c, target, point, cachedHelp);
  if (cachedHelp) result = { ...result, state: helpRenderCached(result.state) };
  const projected = projectKeywordRenderState(c, target, result);
  if (!hasPoint && projected.result.state === target.leaf) return null;
  return {
    target,
    point,
    leaf: target.leaf,
    tab: tab >= 0 ? tab : undefined,
    result: projected.result,
    keywordSource: projected.keywordSource,
    consumePoint: hasPoint,
  };
}

/** Finish a successfully presented secondary Render, including its input.
 * @param {any} c
 * @param {any} receipt
 * @param {boolean} [titleMusicServiced]
 * @returns {void}
 */
export function commitSecondaryRenderPoint(c, receipt, titleMusicServiced = false) {
  const sec = secondaryBucket(c).secondary;
  if (!receipt || sec !== receipt.target || !sec?.owner.isLive()
    || sec.renderPoint !== receipt.point || sec.leaf !== receipt.leaf) return;
  if (receipt.consumePoint !== false) sec.renderPoint = null;
  const { state, effect } = receipt.result;
  if (state !== sec.leaf) {
    advanceOwner(sec.owner);
    sec.leaf = restampState(state, sec.owner);
    if (sec.detail) sec.detail = restampState(sec.detail, sec.owner);
  }
  if (receipt.tab !== undefined) {
    if (choiceTabAvailable(nativeMenuOf(c).snapshot(), receipt.tab)) secondaryTabIconTo(c, receipt.tab);
  } else if (!receipt.optionsServiced) {
    runSecondaryEffect(c, effect, receipt.keywordSource, titleMusicServiced, receipt.optionsCommitResult);
  }
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
}

/** Build the paint plan for the live secondary state (pure assembly).
 * @param {any} c
 * @param {any} [point]
 * @returns {any}
 */
export function buildSecondaryPlan(c, point = secondaryRenderPoint(c)) {
  const sec = secondaryBucket(c).secondary;
  if (!sec || !sec.owner.isLive()) return null;
  const { kind, detail } = sec;
  const leaf = point?.result.state ?? sec.leaf;
  if (kind === 'char') {
    if (detail) {
      return characterDetailPlan(detail, undefined, undefined, {
        packId: packIdOf(c),
        checkColorPrv: sessionOf(c)?.nativeCheckColorPrv === true,
      });
    }
    // Approved ROP1-B215 (S05-T08) / ROP1-B221 (S05-V01): the plan declares the
    // same composite row geometry as the router and the mount.
    return characterListPlan(leaf, undefined, undefined, {
      packId: patchOn(c, 'ROP1-B215') ? packIdOf(c) : null,
    });
  }
  if (kind === 'keyword') {
    if (detail) {
      if (detail.kind === 'keyword-detail') return keywordDetailComposedPlan(leaf, detail, keywordPlanContext(c));
      return keywordDetailPlan(detail);
    }
    const context = keywordPlanContext(c);
    const pendingRead = point?.result.effect;
    // KeywordMenu_Render opens an unread detail before its retiring list draw.
    // Resolve that picture with the read mark; the live bank commits afterward.
    if (packIdOf(c) === 1 && pendingRead?.type === 'open-keyword-detail' && pendingRead.markRead === true) {
      context.keywordStates[pendingRead.id] = 3;
    }
    return keywordMenuPlan(leaf, context);
  }
  // Approved ROP1-B220 (S05-T13): the plan declares the Pack-1 underline union.
  if (kind === 'options') {
    return optionsPlan(leaf, secondaryRtcm(), null, /** @type {any} */ ({
      packId: patchOn(c, 'ROP1-B220') ? packIdOf(c) : null,
    }));
  }
  if (kind === 'quit') return quitMenuPlan(leaf, quitRowLabels(c));
  if (kind === 'help') return helpPlan(leaf);
  return null;
}

/**
 * @param {any} sec
 * @param {any} point
 * @returns {boolean}
 */
function optionsTouchStillValid(sec, point) {
  if (point.target !== sec || !sec?.owner?.isLive()) return false;
  if (sec.renderPoint !== point.point || sec.leaf !== point.leaf) return false;
  return !(point.optionsServiced || point.optionsCommitResult);
}

/**
 * @param {any} c
 * @param {any} sec
 * @param {any} point
 * @returns {void}
 */
function applyOptionsTouchPoint(c, sec, point) {
  const runOptionIntents = c?.api?.runOptionIntents;
  if (typeof runOptionIntents === 'function') {
    const saveResult = runOptionIntents(sec.leaf, point.result.effect.intents);
    if (saveResult?.ok === false) sec.optionsSaveFailed = true;
  }
  point.optionsServiced = true;
}

/**
 * @param {any} c
 * @param {any} sec
 * @param {any} point
 * @returns {void}
 */
function commitOptionsTouchPoint(c, sec, point) {
  const commit = c?.api?.commitOptionsTransaction;
  if (typeof commit !== 'function') return;
  // S24-V01: a staged commit is always a pointer result, and the APK's
  // cancel icon (MainFrame_checkPointCancel 0x4dc94 -> key -16 ->
  // 0x5b31c OptionMenu_SaveFile) saves the live values like the OK key.
  // Only the CLR/Escape key restores (Approved ROP1-B104), and keys never
  // arrive through a staged render point.
  const saveResult = commit([...point.result.effect.options], [...sec.leaf.endings]);
  point.optionsCommitResult = saveResult;
  sec.optionsCommitResult = saveResult;
  if (saveResult?.ok === false) sec.optionsSaveFailed = true;
  firePatch(c, 'ROP1-B104', 'stageAcceptedOptionsTouch.pointerCommit', null);
}

/**
 * OptionMenu_Render 0x5af0c -> OptionMenu_drawBg 0x5abec checks touch input
 * at 0x5aed4..0x5aee8 and invokes OptionMenu_KeyPressed(-4) synchronously
 * before drawing option rows.
 * @param {any} point
 * @param {any} [c]
 * @returns {void}
 */
export function stageAcceptedOptionsTouch(point, c = MENU_LANES.current()) {
  if (!c || packIdOf(c) !== 1 || !point) return;
  const sec = secondaryBucket(c).secondary;
  if (sec?.kind !== 'options' || !optionsTouchStillValid(sec, point)) return;
  const type = point.result?.effect?.type;
  if (type === 'options-apply') {
    applyOptionsTouchPoint(c, sec, point);
    return;
  }
  if (type === 'options-commit') commitOptionsTouchPoint(c, sec, point);
}
