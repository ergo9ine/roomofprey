// @ts-check
/**
 * Secondary key/touch routing.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  choiceTabAvailable,
} from '../../presentation/ui/native-menu.js';
import {
  advanceOwner,
  characterDetailKey,
  characterListKey,
  characterListTouch,
  helpKey,
  helpTouch,
  keywordDetailKey,
  keywordTouch,
  keywordKey,
  optionsKey,
  optionsTouch,
  quitKey,
  quitTouch,
  restampState,
} from '../../presentation/ui/native-secondary-menu.js';
import {
  secondaryTabIconDecision,
} from '../../presentation/render/native-menu-overview.js';
import {
  stateOf,
  syncChromeLane,
  requestOf,
  requestMenuPaintLane,
  requestTitlePaintLane,
  frameLoopOf,
  packIdOf,
  screenOf,
  nativeTitleReturnOwnsInputLane,
  secondaryBucket,
  firePatch,
  nativeMenuOf,
  patchOn,
  menuBucket,
  notifyLane,
  LEAF_TAB_COUNT,
  menusSecondaryInternal,
} from './shared.js';
import {
  secondaryKeyCode,
} from './pure-decisions.js';
import {
  keywordPlanContext,
} from './snapshot.js';
import {
  closeSecondary,
  resetOverviewPresentation,
} from './leaf-lifecycle.js';
import {
  runSecondaryEffect,
  closeSecondaryDetail,
} from './secondary-effects.js';

// ---------------------------------------------------------------------------
// Secondary key/touch routing
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @param {any} sec
 * @returns {void}
 */
function repaintSecondary(c, sec) {
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  const token = requestOf(c);
  if (sec.phase === 'ingame') requestMenuPaintLane(c, token);
  else requestTitlePaintLane(c, token);
}

/**
 * @param {any} c
 * @param {any} sec
 * @param {any} result
 * @returns {boolean}
 */
function applySecondaryKeyResult(c, sec, result) {
  if (!result) return false;
  if (result.state !== sec.leaf) {
    advanceOwner(sec.owner);
    sec.leaf = restampState(result.state, sec.owner);
  }
  runSecondaryEffect(c, result.effect);
  return true;
}

/**
 * Run one effect with the native key-callback hold that keeps BG08 alive
 * across a title Options commit / Help close.
 * @param {any} c
 * @param {boolean} hold
 * @param {() => void} run
 * @returns {void}
 */
function withNativeKeyCallback(c, hold, run) {
  const loop = hold ? frameLoopOf(c) : null;
  if (!loop) {
    run();
    return;
  }
  const prev = loop.nativeKeyCallback;
  loop.nativeKeyCallback = true;
  try {
    run();
  } finally {
    loop.nativeKeyCallback = prev;
  }
}

/**
 * @param {any} c
 * @param {any} sec
 * @param {number} code
 * @returns {void}
 */
function runOptionsKey(c, sec, code) {
  const { state, effect } = optionsKey(sec.leaf, code);
  if (state !== sec.leaf) {
    advanceOwner(sec.owner);
    sec.leaf = restampState(state, sec.owner);
  }
  const loop = frameLoopOf(c);
  const holdKeyBgm = packIdOf(c) === 1 && sec.phase === 'nogame' && screenOf(c) === 'title'
    && effect?.type === 'options-commit' && loop !== null && (typeof loop === 'function' || typeof loop === 'object');
  withNativeKeyCallback(c, holdKeyBgm, () => runSecondaryEffect(c, effect));
}

/**
 * @param {any} c
 * @param {any} sec
 * @param {number} code
 * @returns {void}
 */
function runHelpKey(c, sec, code) {
  const { state, effect } = helpKey(sec.leaf, code);
  if (state !== sec.leaf) {
    advanceOwner(sec.owner);
    sec.leaf = restampState(state, sec.owner);
  }
  const loop = frameLoopOf(c);
  const holdKeyBgm = packIdOf(c) === 1 && sec.phase === 'nogame' && screenOf(c) === 'title'
    && effect?.type === 'close' && loop !== null && (typeof loop === 'function' || typeof loop === 'object');
  withNativeKeyCallback(c, holdKeyBgm, () => runSecondaryEffect(c, effect));
}

/**
 * @param {any} c
 * @param {any} sec
 * @param {number} code
 * @returns {void}
 */
function applySecondaryDetailKey(c, sec, code) {
  const detail = sec.detail;
  const close = detail.kind === 'char-detail'
    ? characterDetailKey(detail, code)
    : keywordDetailKey(detail, code);
  if (packIdOf(c) === 1 ? close?.effect : close) closeSecondaryDetail(c);
}

/**
 * @param {any} c
 * @param {number} code
 * @returns {void}
 */
function emptyCharKey(c, code) {
  // Empty shortcut leaf (OpenShortMenu, no count guard): nav/OK dead
  // (CharMenu_KeyPressed count<=1 @0x2fa30, OK count<=0 @0x2fa58);
  // left/-16 return to the overview (@0x2fa70 -> SetElementFunc).
  if (code === 4) runSecondaryEffect(c, Object.freeze({ type: 'close', reason: 'notebook-overview' }));
  else if (code === -16) runSecondaryEffect(c, Object.freeze({ type: 'close', reason: 'cancel' }));
}

/**
 * @param {any} c
 * @param {any} sec
 * @param {number} code
 * @returns {void}
 */
function dispatchSecondaryKey(c, sec, code) {
  if (sec.kind === 'char' && packIdOf(c) === 1 && sec.leaf.rows.length === 0) {
    emptyCharKey(c, code);
    return;
  }
  if (sec.kind === 'char') {
    applySecondaryKeyResult(c, sec, characterListKey(sec.leaf, code));
    return;
  }
  if (sec.kind === 'keyword') {
    applySecondaryKeyResult(c, sec, keywordKey(sec.leaf, code, keywordPlanContext(c)));
    return;
  }
  if (sec.kind === 'options') {
    runOptionsKey(c, sec, code);
    return;
  }
  if (sec.kind === 'quit') {
    applySecondaryKeyResult(c, sec, quitKey(sec.leaf, code));
    return;
  }
  if (sec.kind === 'help') runHelpKey(c, sec, code);
}

/** Apply a key action to the live secondary owner (exactly one dispatch).
 * @param {any} c
 * @param {string} action
 * @returns {void}
 */
export function secondaryKey(c, action) {
  if (nativeTitleReturnOwnsInputLane(c)) return;
  const sec = secondaryBucket(c).secondary;
  if (!sec || !sec.owner.isLive()) return;
  const code = secondaryKeyCode(action);
  // Approved ROP1-B135 (S12-01): CharMenu_KeyPressed 0x2fa00 takes Left (-3 at 0x2fa38/0x2fa70) to the overview and ignores ASCII '4' (52); the port accepts keypad 4 as the same back shortcut as Left.
  if (code === null) return;
  if (code === 4) firePatch(c, 'ROP1-B135', 'secondaryKey.back', { code });
  if (sec.detail) {
    applySecondaryDetailKey(c, sec, code);
    repaintSecondary(c, sec);
    return;
  }
  dispatchSecondaryKey(c, sec, code);
  repaintSecondary(c, sec);
}

/**
 * Active-leaf notebook icon switch (original
 * `GMenuFrame_checkPointGameMenuIcon`): same icon is entirely inert;
 * a different icon tears the old leaf down with NO save/commit, resets
 * the whole overview presentation (full Initialize, no VM writes), and
 * lands on the REQUESTED OVERVIEW via the existing outer tab pipeline.
 * @param {any} c
 * @param {number} t
 * @returns {string}
 */
export function secondaryTabIconTo(c, t) {
  const menu = nativeMenuOf(c);
  const sec = secondaryBucket(c).secondary;
  const verdict = secondaryTabIconDecision(/** @type {any} */ ({
    outerTab: menu.snapshot().tab,
    tappedTab: t,
    hasSecondary: sec !== null && sec.owner.isLive(),
    secondaryPhase: sec ? sec.phase : null,
    hasDetail: Boolean(sec && sec.detail),
    secondaryKind: sec ? sec.kind : null,
  }));
  if (verdict === 'inert' || verdict === 'ignore' || verdict === 'not-icon-path') return verdict;
  // S15-V01: tab-icon exit drops the pending Approved ROP1-B10 failure unless reported here exactly like secondaryOptionsCommit (once, dismiss-only).
  const pendingOptionsFailure = patchOn(c, 'ROP1-B10') && packIdOf(c) === 1
    && sec !== null && sec.kind === 'options' && sec.optionsSaveFailed === true;
  closeSecondary(c);
  resetOverviewPresentation(c);
  // A leaf tab-icon switch abandons the item transfer chooser: native
  // GMenuFrame_OnMsgGameMenu 0x3b2b8 re-Initializes and discards the
  // CharSelMenu owner, so the transfer draft goes with it before the tab switch.
  menuBucket(c).transferDraft = null;
  // Approved ROP1-B32 (S11-R3-02): the APK retains armed combine ingredient across other leafs; the port clears it.
  if (patchOn(c, 'ROP1-B32')) {
    menuBucket(c).armedCombineSlot = null;
    firePatch(c, 'ROP1-B32', 'secondaryTabIconTo.clearCombine', { tab: t });
  }
  menu.syncExternal({ mergeFirst: menuBucket(c).armedCombineSlot, transferOpen: false });
  menusSecondaryInternal.handleMenuEffect(c, menu.touchTab(t));
  // S15-V01: report the deferred failure after switching, not before, so the overview paint precedes the frame error.
  if (pendingOptionsFailure) {
    notifyLane(c, '설정을 저장하지 못했습니다');
    c?.api?.showFrameError?.('설정을 저장하지 못했습니다.', { retryAction: 'dismiss', showContinue: true });
    firePatch(c, 'ROP1-B10', 'secondaryTabIconTo.deferredFailure', { tab: t });
  }
  return verdict;
}

/**
 * @param {any} c
 * @param {any} sec
 * @returns {boolean}
 */
function frameErrorBlocksSecondaryTouch(c, sec) {
  if (!patchOn(c, 'ROP1-B08')) return false;
  const visible = c?.api?.isFrameErrorVisible;
  if (typeof visible !== 'function' || visible() !== true) return false;
  firePatch(c, 'ROP1-B08', 'secondaryTouchAt.frameError', { kind: sec.kind });
  return true;
}

/**
 * @param {any} c
 * @param {any} sec
 * @param {string} kind
 * @returns {boolean}
 */
function secondaryLatchKind(c, sec, kind) {
  if (packIdOf(c) !== 1) return false;
  if (kind === 'options' || kind === 'quit' || kind === 'help') return true;
  return (kind === 'char' || kind === 'keyword') && !sec.detail;
}

/**
 * Keep the first retained point (ElementPointXY latch).
 * @param {any} c
 * @param {any} sec
 * @param {number} x
 * @param {number} y
 * @returns {void}
 */
function latchSecondaryPoint(c, sec, x, y) {
  // These native leaves install PointXY. The APK keeps the first X>0 point
  // until Render. Approved ROP1-B20 (S06-07): the port also keeps X=0.
  const keepZero = patchOn(c, 'ROP1-B20');
  const minimum = keepZero ? 0 : 1;
  if ((sec.renderPoint?.x ?? -1) >= minimum) return;
  sec.renderPoint = Object.freeze({ x, y });
  if (x === 0) firePatch(c, 'ROP1-B20', 'secondaryTouchAt.keepZero', { kind: sec.kind });
  advanceOwner(sec.owner);
  sec.leaf = restampState(sec.leaf, sec.owner);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  const token = requestOf(c);
  if (sec.phase === 'ingame') requestMenuPaintLane(c, token);
  else requestTitlePaintLane(c, token);
}

/**
 * @param {any} c
 * @returns {{ x: number, w: number, dy: number, h: number }}
 */
export function transferRowZone(c) {
  const pack1 = packIdOf(c) === 1;
  // Approved ROP1-B215 (S05-T08) / ROP1-B221 (S05-V01): Pack 1 uses the
  // composite CharMenu row (x68..170, rowY-4..rowY+15) ahead of the
  // scrollbar halves; packs 2-6 keep the 92x11 row.
  const enabled = pack1 && patchOn(c, 'ROP1-B215');
  return { x: 68, w: enabled ? 103 : 92, dy: enabled ? -4 : 0, h: enabled ? 20 : 11 };
}

/**
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function leafTabAt(c, x, y) {
  // Approved ROP1-B136 (S08-01): strict upper bounds on the leaf icon list
  // (GMenuFrame_checkTouchPoint 0x3b368 icon x13,w15,y95,h15,step22).
  // Approved ROP1-B209 (S05-T01): Pack 1 accepts the grown Keywords/Options
  // leaf zones; the rendered icon strip is the same for every pack.
  const grown = patchOn(c, 'ROP1-B209') && packIdOf(c) === 1;
  const exclusive = patchOn(c, 'ROP1-B136');
  for (let t = 0; t < LEAF_TAB_COUNT; t += 1) {
    const zone = grown && t === 2 ? { x: 13, y: 138, w: 15, h: 16 }
      : grown && t === 3 ? { x: 12, y: 161, w: 16, h: 15 }
        : { x: 13, y: 95 + 22 * t, w: 15, h: 15 };
    const inX = exclusive ? x >= zone.x && x < zone.x + zone.w : x >= zone.x && x <= zone.x + zone.w;
    const inY = exclusive ? y >= zone.y && y < zone.y + zone.h : y >= zone.y && y <= zone.y + zone.h;
    if (inX && inY) return t;
  }
  return -1;
}

/**
 * @param {any} c
 * @param {any} sec
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function secondaryLeafTabTouch(c, sec, x, y) {
  if (sec.phase !== 'ingame' || sec.detail) return false;
  // Leaf tab-icon strip switches notebook tabs (ingame only).
  // Approved ROP1-B136 (S08-01): strict upper bounds (GMenuFrame_checkTouchPoint
  // 0x3b368 icon list x13,w15,y95,h15,step22).
  // Approved ROP1-B209 (S05-T01): Pack 1 also accepts the drawn top row of the
  // Keywords leaf icon and the drawn left column of the Options leaf icon.
  // Same geometry as NATIVE_MENU.leafTabZonesPack1 (kept local so extracted
  // host fragments stay self-contained).
  const t = leafTabAt(c, x, y);
  if (t < 0) return false;
  // Forbidden choice tabs are rejected BEFORE any secondary
  // teardown/reset so the current leaf owner/selection/page
  // survives; allowed different 1/2 take the accepted teardown/
  // full-initialize path to the requested overview, same icon
  // stays inert.
  if (!choiceTabAvailable(nativeMenuOf(c).snapshot(), t)) return true;
  if (patchOn(c, 'ROP1-B136') || patchOn(c, 'ROP1-B209')) {
    firePatch(c, 'ROP1-B136', 'secondaryTouchAt.leafTab', { tab: t });
  }
  secondaryTabIconTo(c, t);
  return true;
}

/**
 * @param {any} c
 * @returns {void}
 */
function secondaryDetailTouch(c) {
  closeSecondaryDetail(c);
}

/**
 * @param {any} c
 * @param {any} sec
 * @param {number} x
 * @param {number} y
 * @returns {any}
 */
function secondaryLeafTouch(c, sec, x, y) {
  const packId = packIdOf(c);
  if (sec.kind === 'char') {
    // Approved ROP1-B215 (S05-T08) / ROP1-B221 (S05-V01): Pack 1 tests the
    // composite row geometry; packs 2-6 keep the native 92x11 row.
    return characterListTouch(sec.leaf, x, y, {
      packId: patchOn(c, 'ROP1-B215') ? packId : null,
    });
  }
  if (sec.kind === 'keyword') return keywordTouch(sec.leaf, x, y, keywordPlanContext(c));
  // Approved ROP1-B220 (S05-T13): Pack 1 tests the 18-row underline union.
  if (sec.kind === 'options') {
    return optionsTouch(sec.leaf, x, y, { packId: patchOn(c, 'ROP1-B220') ? packId : null });
  }
  if (sec.kind === 'quit') return quitTouch(sec.leaf, x, y);
  // Approved ROP1-B210 (S05-T03): Pack 1 covers the painted help down arrow.
  if (sec.kind === 'help') {
    return helpTouch(sec.leaf, x, y, { packId: patchOn(c, 'ROP1-B210') ? packId : null });
  }
  return null;
}

/** Apply a logical 240x400 touch to the live secondary owner.
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @returns {void}
 */
export function secondaryTouchAt(c, x, y) {
  const sec = secondaryBucket(c).secondary;
  if (!sec || !sec.owner.isLive()) return;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  // S15-04: the visible recovery panel (failed Quit-tab save, Approved
  // ROP1-B08) owns every hit area in the frame; a touch that arrives while
  // it shows is dropped, never latched, so it cannot execute on the frame
  // that '계속하기' repaints. The canvas router already has this guard; the
  // mounted transparent leaf controls (including the 8-px rim outside the
  // panel) route here directly.
  if (frameErrorBlocksSecondaryTouch(c, sec)) return;
  const menu = nativeMenuOf(c);
  // Approved ROP1-B25 (S08-V01): the APK keeps a step-2 touch and the Render that installs DONE clears it; the port drops quit touches while the notice is still save-saving.
  if (patchOn(c, 'ROP1-B25') && packIdOf(c) === 1 && sec.kind === 'quit'
    && menu.snapshot().noticeKind === 'save-saving') {
    firePatch(c, 'ROP1-B25', 'secondaryTouchAt.quitSaving', { x, y });
    return;
  }
  if (secondaryLatchKind(c, sec, sec.kind)) {
    latchSecondaryPoint(c, sec, x, y);
    return;
  }
  if (secondaryLeafTabTouch(c, sec, x, y)) return;
  if (sec.detail) {
    secondaryDetailTouch(c);
    return;
  }
  const result = secondaryLeafTouch(c, sec, x, y);
  if (!result) return;
  if (result.state !== sec.leaf) {
    advanceOwner(sec.owner);
    sec.leaf = restampState(result.state, sec.owner);
  }
  runSecondaryEffect(c, result.effect);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  const token = requestOf(c);
  if (sec.phase === 'ingame') requestMenuPaintLane(c, token);
  else requestTitlePaintLane(c, token);
}

/** Help topic/page steps from the positioned mount callbacks.
 * @param {any} c
 * @param {number} delta
 * @returns {void}
 */
export function secondaryHelpTopic(c, delta) {
  const sec = secondaryBucket(c).secondary;
  if (!sec || sec.kind !== 'help') return;
  secondaryKey(c, delta < 0 ? 'left' : 'right');
}

/** Help page steps from the positioned mount callbacks.
 * @param {any} c
 * @param {number} delta
 * @returns {void}
 */
export function secondaryHelpPage(c, delta) {
  const sec = secondaryBucket(c).secondary;
  if (!sec || sec.kind !== 'help') return;
  secondaryKey(c, delta < 0 ? 'up' : 'down');
}
