// @ts-check
/**
 * Pack-1 title menu paint overlay: plan preflight, notebook-base preservation, commit and post-paint input flush.
 */

import {
  nogameNotebookOps,
  paintMenuPlan,
  prepareAndPaintMenu,
} from '../../presentation/render/native-title-menu.js';
import { menuPlanToDrawList } from '../../presentation/render/index.js';
import {
  stateOf,
  titleBucket,
  terminalBucket,
  titleApi,
  chromeBucket,
  packIdOf,
  patchOn,
  firePatch,
  screenOf,
  gateOf,
  secondaryOf,
  requestOf,
  notifyTitle,
  reportTitleError,
  syncChromeTitle,
  refreshTitleMount,
  isNogameNotebookOpen,
  titleWiring,
} from './shared.js';
import {
  buildTitleMenuPlan,
  resolveTitleArt,
} from './art-plans.js';
import {
  dispatchTitleKey,
  dispatchTitleTouch,
  handleTitleIntent,
  titleFreshFlow,
} from './dispatch-transactions.js';

/**
 * Request a title repaint at the input/selection boundary.
 * @param {any} c
 * @param {number | null} [token]
 * @returns {void}
 */
export function requestTitlePaint(c, token) {
  const title = titleBucket(c);
  if (!title?.titleMenu || screenOf(c) !== 'title') return;
  // Native keys change selection/ownership now; MenuFrame_Render draws and
  // advances _mainSprite+0xC on the next scheduled frame, not in the callback.
  // frameLoop already paints the current title owner on every due cadence.
  if (packIdOf(c) === 1) return;
  const liveToken = token ?? requestOf(c);
  paintTitleMenuOverlay(c, liveToken).catch((error) => reportTitleError(c, error, liveToken));
}

// ---------------------------------------------------------------------------
// Title paint overlay (decomposed app.js `paintTitleMenuOverlay`)
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {boolean}
 */
function terminalOverlayOpen(c) {
  const terminal = terminalBucket(c);
  return Boolean(terminal?.rankingOverlay || terminal?.exitOverlay);
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} plan
 * @returns {boolean}
 */
function titlePaintStillCurrent(c, token, plan) {
  const menu = titleBucket(c)?.titleMenu;
  return !!menu && screenOf(c) === 'title' && gateOf(c)?.isCurrent(token) === true
    && typeof menu.isCurrentPlan === 'function' && menu.isCurrentPlan(plan) === true;
}

/**
 * @param {any} c
 * @param {any} state
 * @returns {{ status: string, plan?: any }}
 */
function preflightTitlePlan(c, state) {
  let plan = null;
  try {
    plan = buildTitleMenuPlan(c, state);
  } catch (error) {
    notifyTitle(c, `타이틀 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return { status: 'failed' };
  }
  if (!plan) return { status: 'skipped' };
  // Text preflight: width runs need the recovered bitmap font.
  // Checked before the synchronous commit (which clears first).
  if (plan.ops.some(/** @type {(op: any) => any} */ ((op) => op.op === 'text')) && !titleFontReady(c)) {
    notifyTitle(c, '타이틀 화면 자료가 부족합니다: recovered bitmap font required');
    return { status: 'failed' };
  }
  return { status: 'ready', plan };
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function titleFontReady(c) {
  const font = c?.renderer?.font;
  return !!font && typeof font.drawGlyph === 'function';
}

/**
 * @param {any} confirmRender
 * @returns {boolean}
 */
function isFreshConfirmRender(confirmRender) {
  return confirmRender?.intent?.type === 'start-fresh' && confirmRender.intent.replacesCheckpoint === true;
}

/**
 * Paint the live title menu over the title frame. Only a 'painted'
 * result advances the label counter (exactly once per actual paint);
 * no-game secondary leaves overlay the title base inside the same
 * ownership. Missing art notifies honestly with the last frame kept.
 * @param {any} c
 * @param {number} token
 * @returns {Promise<string>}
 */
export async function paintTitleMenuOverlay(c, token) {
  if (terminalOverlayOpen(c)) return 'suspended';
  const title = titleBucket(c);
  if (!title) return 'skipped';
  if (title.titlePaintBusy) {
    // Pack1 advances the main/new label sprite only in a due native render.
    // A busy cadence leaves the next scheduled tick to paint the latest state.
    if (packIdOf(c) !== 1) title.titlePaintWanted = true;
    return 'busy';
  }
  title.titlePaintBusy = true;
  const pending = { menu: null };
  try {
    return await paintTitleFrame(c, token, pending);
  } finally {
    await finishTitlePaint(c, token, pending.menu);
  }
}

/**
 * Open the confirm-render transaction and resolve the logical state.
 * @param {any} c
 * @param {number} token
 * @param {{ menu: any }} pending
 * @returns {Promise<any>}
 */
async function beginTitlePaintFrame(c, token, pending) {
  const title = titleBucket(c);
  const logicalState = title.titleMenu.state;
  const confirmRender = packIdOf(c) === 1 ? title.titleMenu.beginConfirmRender?.() : null;
  if (confirmRender) pending.menu = title.titleMenu;
  if (!isFreshConfirmRender(confirmRender)) return { logicalState, confirmRender };
  // NewGameSub_KeyPressed 0x5a1a8..0x5a1d4 deletes and creates RTCM14
  // inside this Render, before its option/popup draw. Input waits for flush.
  await titleFreshFlow(c, confirmRender.intent, { deferNoticeArm: true });
  if (title.titleMenu !== pending.menu || screenOf(c) !== 'title' || gateOf(c)?.isCurrent(token) !== true) {
    return { status: 'stale' };
  }
  confirmRender.state = title.titleMenu.state;
  confirmRender.intent = null;
  return { logicalState, confirmRender };
}

/**
 * @param {any} c
 * @param {number} token
 * @param {{ menu: any }} pending
 * @returns {Promise<string>}
 */
async function paintTitleFrame(c, token, pending) {
  const title = titleBucket(c);
  if (!title?.titleMenu || screenOf(c) !== 'title') return 'skipped';
  if (gateOf(c)?.isCurrent(token) !== true) return 'stale';
  const begun = await beginTitlePaintFrame(c, token, pending);
  if (begun.status) return begun.status;
  const logicalState = begun.logicalState;
  const confirmRender = begun.confirmRender;
  const paintState = confirmRender?.state ?? title.titleMenu.paintState ?? logicalState;
  if (!paintState || paintState.view === 'title') return 'title-art';
  const prepared = preflightTitlePlan(c, paintState);
  if (prepared.status !== 'ready') return prepared.status;
  const plan = prepared.plan;
  // Options/Help own the no-game canvas without another MenuFrame_Render. Keep
  // the actual previous main frame outside the notebook until cancel.
  // OptionMenu_Render0x5af2c..0x5af40 paints only the notebook and its leaf.
  const preserveNotebookBase = packIdOf(c) === 1 && isNogameNotebookOpen(c);
  const status = preserveNotebookBase ? 'painted' : await prepareAndPaintMenu(
    c?.renderer ?? null, () => resolveTitleArt(c), plan,
    () => (title.titleMenu ? title.titleMenu.paintIdentity() : null),
    { nativeAlpha: packIdOf(c) === 1 },
  );
  if (status !== 'painted') return status;
  const secondary = secondaryOf(c);
  if (secondary) return paintTitleNotebookOverlay(c, token, plan, secondary);
  return commitTitleMenuPaint(c, token, plan, logicalState, confirmRender);
}

/**
 * @param {any} secondary
 * @returns {number | null}
 */
function notebookHeadingChild(secondary) {
  if (secondary.kind === 'options') return 3;
  if (secondary.kind === 'help') return 4;
  return null;
}

/**
 * Paint a title menu plan through the fb565 Draw-List IR when the renderer
 * supports it, else the legacy canvas painter.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @param {any} [opts]
 */
function paintTitleMenuSurface(renderer, assets, plan, opts = {}) {
  if (renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.executeUiDrawList === 'function') {
    renderer.executeUiDrawList(menuPlanToDrawList(plan, assets, renderer.font, opts));
  } else {
    paintMenuPlan(renderer, assets, plan, opts);
  }
}

/**
 * Paint the retained main frame at full alpha before the ranking notebook.
 * @param {any} c
 * @param {any} noteGroups
 * @param {any} plan
 * @returns {boolean}
 */
function paintRetainedTitleBackdrop(c, noteGroups, plan) {
  const retained = titleBucket(c)?.titleMenu?.lastPaintedPlan;
  if (packIdOf(c) !== 1 || !plan || plan.view !== 'main') return false;
  if (!retained?.ops?.[1] || retained.ops[1].alpha === 1) return false;
  if (!patchOn(c, 'ROP1-B289') || !patchOn(c, 'ROP1-B134')) return false;
  // Approved ROP1-B289 (S08-03): MenuFrame_drawBack 0x5205c dims the main
  // backdrop to 150/255 only for the frame drawn at stored counter 11 or
  // 13, and MenuFrame_Render 0x52170 then stores drawn+1 — with the leaf
  // open the stored counter already reads 12 or 1, so the correction keys
  // off the retained plan's own backdrop alpha (titleMenu.lastPaintedPlan),
  // never state.anim; the retained rows and label frame are repainted as
  // drawn, at full alpha (1) like ROP1-B134, before the notebook.
  const correctedOps = retained.ops.map(/** @type {(op: any, idx: number) => any} */ ((op, idx) => (idx === 1 ? { ...op, alpha: 1 } : op)));
  paintTitleMenuSurface(c?.renderer ?? null, noteGroups, { ...retained, ops: correctedOps }, { nativeAlpha: true });
  firePatch(c, 'ROP1-B289', 'title-front:retained-backdrop', { view: plan.view }, true);
  firePatch(c, 'ROP1-B134', 'title-front:retained-backdrop-alpha', { alpha: 1 }, true);
  return true;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} plan
 * @param {number} headingChild
 * @returns {Promise<string>}
 */
async function paintNogameNotebookBase(c, token, plan, headingChild) {
  if (!titlePaintStillCurrent(c, token, plan)) return 'stale';
  let noteGroups = null;
  try {
    noteGroups = await resolveTitleArt(c);
  } catch (error) {
    notifyTitle(c, `타이틀 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return 'failed';
  }
  if (!titlePaintStillCurrent(c, token, plan)) return 'stale';
  if (!isNogameNotebookOpen(c)) return 'stale';
  let noteOps = null;
  try {
    noteOps = nogameNotebookOps(stateOf(c)?.assets?.sprites?.get?.('s/RCNO') ?? null, headingChild);
  } catch (error) {
    notifyTitle(c, `타이틀 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return 'failed';
  }
  try {
    paintRetainedTitleBackdrop(c, noteGroups, plan);
  } catch (error) {
    notifyTitle(c, `타이틀 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return 'failed';
  }
  try {
    paintTitleMenuSurface(c?.renderer ?? null, noteGroups, { ops: noteOps });
  } catch (error) {
    notifyTitle(c, `타이틀 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return 'failed';
  }
  return 'painted';
}

/**
 * @param {any} c
 * @param {any} secondary
 * @param {any} point
 * @returns {boolean}
 */
function titleMusicServicedByPoint(c, secondary, point) {
  const titleMusicServiced = packIdOf(c) === 1 && point?.target === secondary && secondary?.owner?.isLive()
    && secondary.renderPoint === point.point && secondary.leaf === point.leaf
    && ((secondary.kind === 'help' && point.result?.effect?.type === 'close' && point.result.effect.reason === 'title-main')
      // S24-V01: the cancel-icon touch runs OptionMenu_KeyPressed key -16
      // (0x4dc94 -> 0x5b31c), which installs MenuFrame before the retiring
      // frame is flushed, exactly like the CLR key.
      || (secondary.kind === 'options' && secondary.phase === 'nogame' && point.result?.effect?.type === 'options-commit'));
  return titleMusicServiced === true;
}

/**
 * @param {any} c
 * @param {any} secondaryPaint
 * @param {any} secondary
 * @returns {string}
 */
function finishSecondaryTitlePaint(c, secondaryPaint, secondary) {
  const point = secondaryPaint.point;
  const titleMusicServiced = titleMusicServicedByPoint(c, secondary, point);
  const stage = c?.api?.stageAcceptedOptionsTouch;
  if (typeof stage === 'function') stage(point);
  if (titleMusicServiced) {
    // HelpMenu_KeyPressed 0x4a1b0 and OptionMenu_KeyPressed 0x5b348 install
    // MenuFrame (load8/play1 at 0x51f24..30) before the retiring frame is flushed.
    c?.api?.syncTitleDestinationMusic?.('secondary', titleBucket(c)?.titleMenu?.state?.view);
  }
  c?.renderer?.present?.();
  c?.api?.commitSecondaryRenderPoint?.(point, titleMusicServiced);
  return 'painted';
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} plan
 * @param {any} secondary
 * @returns {Promise<string>}
 */
async function paintTitleNotebookOverlay(c, token, plan, secondary) {
  if (secondary.phase !== 'nogame') return 'stale';
  const headingChild = notebookHeadingChild(secondary);
  if (headingChild !== null) {
    const baseStatus = await paintNogameNotebookBase(c, token, plan, headingChild);
    if (baseStatus !== 'painted') return baseStatus;
  }
  const secondaryPaint = typeof c?.api?.paintSecondaryOverlay === 'function'
    ? await c.api.paintSecondaryOverlay() : null;
  if (!secondaryPaint) return 'skipped';
  if (secondaryPaint.status === 'failed' || secondaryPaint.status === 'stale') return secondaryPaint.status;
  if (!titlePaintStillCurrent(c, token, plan)) return 'stale';
  // Frozen counter: the nogame leaf owns the element, so the main
  // frame underneath must not advance (no commitPaint).
  return finishSecondaryTitlePaint(c, secondaryPaint, secondary);
}

/**
 * @param {any} before
 * @param {any} after
 * @returns {boolean}
 */
function titleSelectionChanged(before, after) {
  return after.view !== before.view || after.newSelected !== before.newSelected
    || after.mainSelected !== before.mainSelected || after.endingSelected !== before.endingSelected;
}

/**
 * Destination music boundaries on a committed title paint.
 * @param {any} c
 * @param {any} logicalState
 * @param {any} committedState
 * @param {boolean} newCancelInstallsMain
 * @returns {void}
 */
function syncTitleCommitMusic(c, logicalState, committedState, newCancelInstallsMain) {
  const sync = titleApi(c, 'syncTitleDestinationMusic');
  if (!sync) return;
  if (newCancelInstallsMain) {
    // NewGame_checkTouchPoint0x59e9c -> MenuFrame_SetElementFunc0x51f24
    // restarts clip8 before NewGame_Render finishes its old rows/flush.
    // Keep the entered picture and its post-present counter commit.
    sync(logicalState.view, 'main');
    return;
  }
  // Other title returns keep their existing destination music boundary.
  if (logicalState.view !== 'main' && committedState?.view === 'main') sync(logicalState.view, 'main');
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} plan
 * @param {any} logicalState
 * @param {any} confirmRender
 * @returns {string}
 */
function commitTitleMenuPaint(c, token, plan, logicalState, confirmRender) {
  const title = titleBucket(c);
  if (!title?.titleMenu || screenOf(c) !== 'title' || gateOf(c)?.isCurrent(token) !== true) return 'stale';
  if (title.titleMenu.isCurrentPlan(plan) !== true) return 'stale';
  const newCancelInstallsMain = packIdOf(c) === 1 && title.titleMenu.newCancelPending === true;
  c?.renderer?.present?.();
  const committedState = title.titleMenu.commitPaint(plan);
  const paintIntent = title.titleMenu.consumePaintIntent();
  syncTitleCommitMusic(c, logicalState, committedState, newCancelInstallsMain);
  if (committedState && titleSelectionChanged(logicalState, committedState)) {
    chromeBucket(c).lastPanelSig = null;
    refreshTitleMount(c);
    syncChromeTitle(c);
  }
  if (paintIntent) handleTitleIntent(c, paintIntent);
  if (confirmRender?.intent) handleTitleIntent(c, confirmRender.intent);
  return 'painted';
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} confirmRenderMenu
 * @returns {Promise<void>}
 */
async function finishTitlePaint(c, token, confirmRenderMenu) {
  const title = titleBucket(c);
  title.titlePaintBusy = false;
  // D-08: the guest's timerCB is atomic with respect to input. In particular,
  // asynchronous checkpoint preparation must not admit a key before flush.
  const inputs = typeof confirmRenderMenu?.endConfirmRender === 'function'
    ? confirmRenderMenu.endConfirmRender() : [];
  if (title.titleMenu === confirmRenderMenu && screenOf(c) === 'title') {
    for (const input of inputs) {
      if (Object.hasOwn(input, 'key')) await dispatchTitleKey(c, input.key);
      else await dispatchTitleTouch(c, input.x, input.y);
    }
  }
  if (!title.titlePaintWanted) return;
  title.titlePaintWanted = false;
  if (packIdOf(c) !== 1 && title.titleMenu && screenOf(c) === 'title' && gateOf(c)?.isCurrent(token) === true) {
    paintTitleMenuOverlay(c, token).catch((error) => reportTitleError(c, error, token));
  }
}

titleWiring.requestTitlePaint = requestTitlePaint;
