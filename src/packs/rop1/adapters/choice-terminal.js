// @ts-check
/**
 * Pack-1 blocking-choice owner, GO/credits terminal presentations,
 * ranking/exit overlays, and the menu-owned acquisition queue.
 *
 * This lane is the Option-A extraction of `src/app.js` L2505-L4487. It keeps
 * every original helper name so the host cutover can bind the seams on
 * `c.api` one-for-one. Cross-lane work (paint gating, chrome sync, native
 * notebook open state, title art/menu paint, audio owners, and the typed
 * completion resolvers) is always reached through `c.api.<fnName>(...)`.
 *
 * State lives in the Stage-4A buckets:
 * - `c.state.choice`   — blocking-choice owner/layer/receipts.
 * - `c.state.terminal` — GO/credits/ranking/exit owners and receipts.
 * - `c.state.acquire`  — menu acquisition queue/layer/mount generation.
 *
 * PatchPolicy ids gated here: ROP1-B20, B53, B118 (forwarded policy),
 * B134, B139, B145, B234, B239, B242, B259 and B289.
 */

import {
  CHOICE_SOFTKEY_ZONE,
  CHOICE_SOFTKEY_ZONE_NO_BUTTON,
  SKIP_SOFTKEY_ZONE,
  SKIP_SOFTKEY_ZONE_NO_BUTTON,
  choiceRequestFor,
  isSameChoiceReceipt,
  isSameOwnerSession,
  probeDrawableOnContext,
} from '../domain/native-choice-state.js';
import {
  createNativeChoice,
  mountNativeChoiceLayer,
  pointInRowInclusive,
} from '../presentation/ui/native-choice.js';
import { createNativeGameOver } from '../presentation/ui/native-game-over.js';
import { gameOverPlan, paintGameOverPlan } from '../presentation/render/native-game-over.js';
import { createNativeCredits } from '../presentation/ui/native-credits.js';
import { creditsPlan, paintCreditsPlan } from '../presentation/render/native-credits.js';
import { paintMenuPlan } from '../presentation/render/native-title-menu.js';
import {
  gameOverPlanToDrawList,
  creditsPlanToDrawList,
  menuPlanToDrawList,
  networkPlanToDrawList,
} from '../presentation/render/index.js';
import { stageAndCommitTerminalPlan } from '../presentation/ui/native-terminal-compositor.js';
import {
  createNativeNetworkMenu,
  describeExitPanel,
  keyForEvent as rankingKeyForEvent,
  mountNativeExitAdapter,
  mountNativeNetworkMenu,
} from '../presentation/ui/native-network-menu.js';
import { networkMenuPlan, prepareAndPaintNetwork } from '../presentation/render/native-network-menu.js';
import { getNetworkText } from '../../../resources/native-network-text.js';
import { getRtcm } from '../../../resources/native-menu-text.js';
import { createTerminalReceipt } from '../presentation/ui/native-terminal-controller.js';
import {
  PACK1_NATIVE_MAX_RANK_SECONDS,
  loadRank,
  recordHappyEndClear,
} from '../../../storage/profile.js';
import {
  getCharacterProfile,
  getItemName,
  getKeywordSubject,
  getProfileName,
  getUiText,
} from '../../../resources/catalogs.js';
import { getLinkedText } from '../../../resources/linked-text.js';
import { groupChildren } from '../../../resources/assets.js';
import { describeAcquisitionDraw, mountNativeAcquisitionLayer } from '../presentation/ui/native-acquisition.js';
import { TITLE_CADENCE_MS } from '../presentation/render/title.js';
import { writeLastGame } from '../../../ui/game-select.js';
import { getActiveGamePack } from '../../../game/active-pack.js';
import {
  isInspectMode,
  registerRop1LaneApi,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1PolicyOf,
  rop1WallNow,
} from './state.js';

/** Native Pack-1 skip/choice soft-key zone (MainFrame_checkPointSoftKey2). */
const NATIVE_SKIP_SOFTKEY_ZONE = Object.freeze({ x0: 198, x1: 238, y0: 383, y1: 398 });
const NATIVE_CHOICE_SOFTKEY_ZONE = Object.freeze({ x0: 198, x1: 238, y0: 383, y1: 398 });
/** Strict upper bounds used by Approved ROP1-B145 at this site. */
const STRICT_CHOICE_SOFTKEY_ZONE = Object.freeze({ x0: 198, x1: 237, y0: 383, y1: 397 });

/**
 * Resolve the owner document from the host context, then the page global.
 * @param {any} c
 * @returns {any}
 */
function docOf(c) {
  return c?.doc ?? c?.document ?? c?.runtime?.document
    ?? (typeof document !== 'undefined' ? document : null);
}

/**
 * Lane instance handed to every helper: shared host context plus the exact
 * inspect-mode bit the app captured at boot.
 * @param {any} c
 * @returns {{ c: any, inspect: boolean }}
 */
function createChoiceTerminalHost(c) {
  const onBrowser = typeof location !== 'undefined' && location !== null
    && typeof location.search === 'string';
  return { c, inspect: onBrowser ? isInspectMode(location.search) : false };
}

/** @param {any} h */
function laneSession(h) {
  return h.c.state.session.session;
}

/** @param {any} h */
function laneRequest(h) {
  return h.c.state.session.request;
}

/** @param {any} h */
function laneScreen(h) {
  return h.c.state.screen.screen;
}

/** @param {any} h @returns {any} */
function lanePack(h) {
  return getActiveGamePack()
    ?? h?.c?.runtime?.gamePack
    ?? h?.c?.ports?.gamePack
    ?? h?.c?.state?.session?.session?.gamePack
    ?? null;
}

/** @param {any} h @returns {any} */
function lanePackId(h) {
  return lanePack(h)?.id ?? null;
}

/** @param {any} h */
function laneInspect(h) {
  return h.inspect === true;
}

/**
 * @param {any} h
 * @param {any} token
 * @returns {boolean}
 */
function laneGateCurrent(h, token) {
  return h.c.gate?.isCurrent?.(token) === true;
}

/**
 * @param {any} h
 * @param {string} text
 */
function laneNotify(h, text) {
  const notify = h.c.api?.notify ?? h.c.api?.showNotice;
  if (typeof notify === 'function') notify.call(h.c.api, text);
}

/**
 * @param {any} h
 * @param {any} error
 */
function laneReportError(h, error) {
  const report = h.c.api?.reportError;
  if (typeof report === 'function') report(error);
}

/**
 * @param {any} h
 * @param {string} message
 */
function laneWarn(h, message) {
  const warn = h.c.api?.warn;
  if (typeof warn === 'function') warn(message);
}

/**
 * Resolve one manifest child group through the assets seam, with the original
 * pure `groupChildren` fallback so standalone harness contexts keep working.
 * @param {any} h
 * @param {string} name
 * @returns {Array<{ url: string, format: any }>}
 */
function laneChildItems(h, name) {
  const apiItems = h.c.api?.childItems;
  if (typeof apiItems === 'function') return apiItems(name);
  const manifest = h.c.state.assets.manifest;
  if (!manifest) return [];
  return groupChildren(manifest, name).map(/** @type {(image: any) => any} */ ((image) => ({ url: image.src, format: image.format })));
}

/** @param {any} h */
function laneSyncChrome(h) {
  h.c.api?.syncChrome?.();
}

/** @param {any} h */
function laneBuildInspector(h) {
  if (laneInspect(h)) h.c.api?.buildInspector?.();
}

/** @param {any} h */
function laneClearPanelSig(h) {
  h.c.state.chrome.lastPanelSig = null;
}

/**
 * @param {any} h
 * @param {number} token
 */
function laneRenderGame(h, token) {
  h.c.api?.renderGame?.(token);
}

/**
 * @param {any} h
 * @param {string} label
 * @param {() => void} fn
 */
function laneRunAction(h, label, fn) {
  const runAction = h.c.api?.runAction;
  if (typeof runAction === 'function') {
    runAction(label, fn);
    return;
  }
  fn();
}

/** @param {any} h */
function laneMenuOpen(h) {
  const direct = h.c.api?.nativeMenuIsOpen;
  if (typeof direct === 'function') return direct() === true;
  const menu = h.c.api?.nativeMenu;
  if (menu && typeof menu.isOpen === 'function') return menu.isOpen() === true;
  if (typeof menu === 'function') {
    const value = menu();
    if (value && typeof value.isOpen === 'function') return value.isOpen() === true;
  }
  const port = h.c.ports?.nativeMenu;
  if (port) return port.isOpen?.() === true;
  return h.c.nativeMenu?.isOpen?.() === true;
}

/** @param {any} h */
function laneMinimapOpen(h) {
  const direct = h.c.api?.minimapIsOpen;
  if (typeof direct === 'function') return direct() === true;
  const controller = h.c.api?.minimapController;
  if (controller && typeof controller.isOpen === 'function') return controller.isOpen() === true;
  if (typeof controller === 'function') {
    const value = controller();
    if (value && typeof value.isOpen === 'function') return value.isOpen() === true;
  }
  const port = h.c.ports?.minimapController;
  if (port) return port.isOpen?.() === true;
  return h.c.minimapController?.isOpen?.() === true;
}

/** @param {any} h */
function lanePaintOwner(h) {
  const direct = h.c.api?.paintOwner;
  if (direct && typeof direct.busy === 'function') return direct;
  if (typeof direct === 'function') {
    const value = direct();
    if (value) return value;
  }
  return h.c.runtime?.paintOwner ?? h.c.ports?.paintOwner ?? null;
}

/** @param {any} h */
function lanePaintBusy(h) {
  const direct = h.c.api?.paintOwnerBusy;
  if (typeof direct === 'function') return direct() === true;
  return lanePaintOwner(h)?.busy?.() === true;
}

/**
 * @param {any} h
 * @param {number} token
 */
function lanePaintIsOwner(h, token) {
  const direct = h.c.api?.paintOwnerIsOwner;
  if (typeof direct === 'function') return direct(token) === true;
  return lanePaintOwner(h)?.isOwner?.(token) === true;
}

/** @param {any} h */
function laneAudioOwner(h) {
  const direct = h.c.api?.audioOwner;
  if (direct && typeof direct.stopBgm === 'function') return direct;
  if (typeof direct === 'function') return direct();
  const getter = h.c.api?.getAudioOwner;
  if (typeof getter === 'function') return getter();
  return h.c.ports?.audioOwner ?? null;
}

/** @param {any} h */
function laneFrameLoop(h) {
  const loop = h.c.api?.frameLoop;
  if (typeof loop === 'function') return loop;
  const runtimeLoop = h.c.runtime?.frameLoop;
  return typeof runtimeLoop === 'function' ? runtimeLoop : null;
}

/** @param {any} h */
function laneNow(h) {
  const clock = h.c.api?.gameTouchClock;
  if (typeof clock === 'function') return clock();
  return rop1PerfNow(h.c);
}

/**
 * Playtime wall-clock sample. An injected perf clock (or the real
 * `performance.now`) wins; the native touch clock and finally the host wall
 * clock are the fallbacks when no perf clock exists.
 * @param {any} h
 * @returns {number}
 */
function playtimeNow(h) {
  const c = h?.c;
  const injected = c?.runtime?.perfNow ?? c?.ports?.perfNow ?? c?.performance?.now;
  const hasGlobalPerf = typeof performance !== 'undefined' && performance
    && typeof performance.now === 'function';
  if (typeof injected === 'function' || hasGlobalPerf) return Math.trunc(rop1PerfNow(c));
  const clock = c?.api?.gameTouchClock;
  return Math.trunc(typeof clock === 'function' ? clock() : rop1WallNow(c));
}

/**
 * @param {number} lastTick
 * @param {number} now
 * @param {number} period
 * @returns {number}
 */
function nextTickAnchor(lastTick, now, period) {
  if (!Number.isFinite(period) || period <= 0) throw new RangeError('app: tick period must be positive');
  if (!Number.isFinite(lastTick) || !Number.isFinite(now)) return now;
  return Math.max(lastTick + period, now + 30 - period);
}

/**
 * @param {number} x
 * @param {number} y
 * @param {{ x0: number, x1: number, y0: number, y1: number }} zone
 * @returns {boolean}
 */
function pointInZone(x, y, zone) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1;
}

/* ===== Blocking choice owner ===== */

/** @param {any} h */
function ensureNativeChoiceLayer(h) {
  const state = h.c.state.choice;
  if (state.nativeChoiceLayer) return state.nativeChoiceLayer;
  const frameWrap = h.c.dom?.frameWrap ?? h.c.state.dom?.frameWrap ?? null;
  const doc = docOf(h.c);
  if (!doc || !frameWrap) return null;
  const layer = doc.createElement('div');
  layer.id = 'native-choice-layer';
  layer.hidden = true;
  try {
    layer.setAttribute('data-choice', 'native-choice');
  } catch { /* expected: detached DOM shims may reject attributes */ }
  frameWrap.append(layer);
  state.nativeChoiceLayer = layer;
  return layer;
}

/**
 * Pack1 tickEvent (EventMgr_Render 0x396a8) sees phase1 before drawSelect
 * decrements it to zero at 0x35bf4. Its NEXT scheduled event tick owns
 * resume, before painting; no paint receipt may pump the continuation.
 * Other packs retain their phase-0 post-paint close.
 * @param {any} tick
 * @param {number} _phaseAtPaint
 * @param {string} ownerId
 * @param {number} packId
 * @returns {boolean}
 */
function choiceResumeDue(tick, _phaseAtPaint, ownerId, packId) {
  if (!tick || tick.id !== ownerId) return false;
  return packId !== 1 && tick.effect === 'close';
}

/**
 * Detach the choice owner: teardown controller + layer, reset receipts.
 * @param {any} h
 * @returns {void}
 */
function detachChoiceOwner(h) {
  const state = h.c.state.choice;
  try {
    state.choiceOwner?.controller?.teardown?.();
  } catch { /* expected: teardown must stay best-effort */ }
  try {
    state.choiceOwner?.mount?.teardown?.();
  } catch { /* expected: teardown must stay best-effort */ }
  state.choiceOwner = null;
  state.choicePaintTracker.reset(null);
  state.choiceLayerKey = null;
  // Never leave keyboard focus on a detached node: return it to canvas.
  try {
    const layer = state.nativeChoiceLayer;
    const doc = docOf(h.c);
    const active = doc ? doc.activeElement : null;
    if (layer && active && layer.contains(active)) {
      if (typeof active.blur === 'function') active.blur();
      h.c.api?.focusCanvas?.();
    }
  } catch { /* expected: detached focus repair is best-effort */ }
  const layer = state.nativeChoiceLayer;
  if (layer) {
    try {
      while (layer.firstChild) layer.removeChild(layer.firstChild);
      layer.hidden = true;
      if (typeof layer.setAttribute === 'function') layer.setAttribute('aria-hidden', 'true');
      layer.removeAttribute('data-choice-id');
    } catch { /* expected: teardown must stay best-effort */ }
  }
}

/**
 * True when the owner matches the live session + pending select id.
 * @param {any} h
 * @returns {boolean}
 */
function choiceOwnerLive(h) {
  const state = h.c.state.choice;
  const session = laneSession(h);
  if (!state.choiceOwner || !session || h.c.state.session.halt) return false;
  if (state.choiceOwner.session !== session) return false;
  try {
    const live = session.snapshot();
    if (!live || live.wait !== 'select' || !live.select) return false;
    return live.select.id === state.choiceOwner.id;
  } catch {
    /* expected: a halting VM snapshot cannot keep the owner live */
    return false;
  }
}

/**
 * Sync the immutable choice owner from the live VM snapshot. Creates the
 * controller on a new pending id, keeps it across notebook open/return
 * (same session + id preserves selection/body/quest), and detaches on
 * session swap, wait change, or id replacement (identical labels get a
 * new id, so stale intents drop via the id check).
 * @param {any} h
 * @returns {any}
 */
function syncChoiceOwner(h) {
  const state = h.c.state.choice;
  const session = laneSession(h);
  if (laneScreen(h) !== 'game' || !session || h.c.state.session.halt) {
    if (state.choiceOwner) detachChoiceOwner(h);
    return null;
  }
  let live = null;
  try {
    live = session.snapshot();
  } catch {
    /* expected: a halting VM snapshot drops the native owner */
    if (state.choiceOwner) detachChoiceOwner(h);
    return null;
  }
  if (!live || live.wait !== 'select' || !live.select || typeof live.select.id !== 'string') {
    if (state.choiceOwner) detachChoiceOwner(h);
    return null;
  }
  if (state.choiceOwner && (state.choiceOwner.session !== session || state.choiceOwner.id !== live.select.id)) {
    detachChoiceOwner(h);
  }
  if (!state.choiceOwner) {
    let req = null;
    try {
      req = choiceRequestFor(live);
    } catch {
      /* expected: unrenderable choice art keeps no owner */
      return null;
    }
    let controller = null;
    try {
      controller = createNativeChoice({
        id: req.id,
        opcode: req.opcode,
        labels: req.labels,
        body: req.body,
        quests: req.quests,
        W: req.W,
        H: req.H,
      });
    } catch {
      /* expected: the native choice controller rejects invalid art */
      return null;
    }
    state.choiceOwner = { session, id: req.id, controller, mount: null, pendingPoint: null };
    state.choicePaintTracker.reset(req.id);
  }
  return state.choiceOwner;
}

/** @param {any} h @param {any} layer */
function hideChoiceLayer(h, layer) {
  const state = h.c.state.choice;
  try {
    layer.hidden = true;
    if (typeof layer.setAttribute === 'function') layer.setAttribute('aria-hidden', 'true');
  } catch { /* expected: detached DOM shims reject attributes */ }
  state.choiceLayerKey = null;
}

/**
 * @param {any} h
 * @param {any} layer
 * @param {any} owner
 * @param {any} snap
 * @param {string} key
 */
function mountChoiceLayerControl(h, layer, owner, snap, key) {
  const state = h.c.state.choice;
  const session = laneSession(h);
  try {
    owner.mount?.teardown?.();
  } catch { /* expected: remount clears first */ }
  owner.mount = null;
  state.choiceLayerKey = key;
  const mountedId = owner.id;
  const mountedSession = owner.session;
  try {
    owner.mount = mountNativeChoiceLayer(docOf(h.c), layer, snap, {
      nativePointerPress: session?.gamePack?.id === 1,
      pointForEvent: session?.gamePack?.id === 1 ? /** @type {(event: any) => any} */ ((event) => h.c.api?.eventLogicalPoint?.(event)) : undefined,
      onNativePointerPress: session?.gamePack?.id === 1 ? () => h.c.api?.unlockAudio?.() : null,
      onPoint: /** @type {(first: any, second: any, third: any) => void} */ ((first, second, third) => {
        const [id, x, y] = third !== undefined ? [first, second, third] : [mountedId, first, second];
        if (id !== mountedId || mountedSession !== laneSession(h)) return;
        if (laneSession(h)?.gamePack?.id === 1) queueNativeChoicePoint(h, x, y);
      }),
      onSelect: /** @type {(id: any, index: any) => void} */ ((id, index) => {
        if (id !== mountedId || mountedSession !== laneSession(h)) return;
        if (laneSession(h)?.gamePack?.id === 1) { queueNativeChoiceRow(h, index, mountedId); return; }
        choiceSelectRow(h, index, mountedId);
      }),
      onConfirm: /** @type {(id: any, index: any) => void} */ ((id, index) => {
        if (id !== mountedId || mountedSession !== laneSession(h)) return;
        if (laneSession(h)?.gamePack?.id === 1) { queueNativeChoiceRow(h, index, mountedId); return; }
        choiceConfirmRow(h, index, mountedId);
      }),
    });
    try {
      layer.setAttribute('data-choice-id', String(mountedId));
    } catch { /* expected: detached DOM shims reject attributes */ }
  } catch (error) {
    laneReportError(h, error);
  }
}

/**
 * Sync the transparent accessible row layer over the exact native rows.
 * @param {any} h
 * @returns {void}
 */
function syncNativeChoiceLayer(h) {
  const layer = ensureNativeChoiceLayer(h);
  if (!layer) return;
  const state = h.c.state.choice;
  // [audit-B] dom-row-layer-extra-input: the transparent DOM row buttons add
  // a focus/Tab/Enter input path the original never had (and re-focus on every
  // cursor move). The visible/accessible choice surface is the canvas, owned
  // by the host document keymap; keep the transparent layer only behind the
  // documented `?inspect=1` harness.
  if (!laneInspect(h)) {
    const owner = state.choiceOwner;
    try { owner?.mount?.teardown?.(); } catch { /* expected: remount clears first */ }
    if (owner) owner.mount = null;
    hideChoiceLayer(h, layer);
    return;
  }
  // Menu holds choice animation frozen: keep the controller (selection/body
  // preserved) but hide the row controls beneath the modal. The mount key
  // resets so ordinary return remounts the SAME controller state fresh.
  if (laneMenuOpen(h)) {
    hideChoiceLayer(h, layer);
    return;
  }
  const owner = syncChoiceOwner(h);
  if (!owner) return;
  let snap = null;
  try {
    snap = owner.controller.snapshot();
  } catch {
    /* expected: a detached controller cannot remount */
    return;
  }
  // Remount only on owner/state change: repeated syncs must not churn
  // controls, steal focus, or disturb a replacement mount. The key covers
  // the exact controller identity + presentation state.
  const key = `${owner.id}:${snap.phase}:${snap.selection}:${snap.confirmed === true ? 1 : 0}:${snap.closed === true ? 1 : 0}`;
  if (owner.mount && state.choiceLayerKey === key) return;
  mountChoiceLayerControl(h, layer, owner, snap, key);
}

/**
 * Live select snapshot bound to one choice owner, or null.
 * @param {any} h
 * @param {any} owner
 */
function liveChoiceForOwner(h, owner) {
  const session = laneSession(h);
  let live = null;
  try {
    live = session.snapshot();
  } catch {
    /* expected: a halting VM snapshot rejects row input */
    return null;
  }
  if (!live || live.wait !== 'select' || !live.select || live.select.id !== owner.id) return null;
  if (live.select.confirmed === true) return null;
  return live;
}

/**
 * Phase-9 controller snapshot that can accept row movement, or null.
 * @param {any} owner
 * @param {number} index
 */
function choiceRowBefore(owner, index) {
  const before = owner.controller.snapshot();
  if (before.phase !== 9 || before.detached === true || before.closed === true) return null;
  if (!Number.isInteger(index) || index < 0 || index >= before.labels.length) return null;
  return before;
}

/**
 * Choice row select (tap different row / up-down): presentation only, no
 * VM write, no quest, no pump. Validates owner + phase 9 before touching
 * the controller.
 * @param {any} h
 * @param {number} index
 * @param {string} [expectedId]
 */
function choiceSelectRow(h, index, expectedId) {
  if (laneMenuOpen(h)) return;
  if (!choiceOwnerLive(h)) return;
  const state = h.c.state.choice;
  const owner = state.choiceOwner;
  const session = laneSession(h);
  if (expectedId !== undefined && expectedId !== null && expectedId !== owner.id) return;
  if (!liveChoiceForOwner(h, owner)) return;
  const before = choiceRowBefore(owner, index);
  if (!before) return;
  const current = before.selection;
  if (index === current) {
    choiceConfirmRow(h, index, owner.id);
    return;
  }
  const delta = (index - current + before.labels.length) % before.labels.length;
  const steps = delta <= before.labels.length / 2 ? delta : delta - before.labels.length;
  const key = steps >= 0 ? 'ArrowDown' : 'ArrowUp';
  const count = Math.abs(steps);
  for (let i = 0; i < count; i++) {
    const after = owner.controller.snapshot();
    if (after.phase !== 9) return;
    owner.controller.handleKey(key);
  }
  if (session?.select) session.select.selected = owner.controller.snapshot().selection; // [lane-final] native checkTouchSelect @0x35670 strbne cursor move
  h.c.state.session.lastSnap = session.snapshot(); // [lane-final]
  laneBuildInspector(h); // [lane-final]
  laneClearPanelSig(h);
  laneSyncChrome(h);
  if (session.gamePack?.id !== 1 && !lanePaintBusy(h)) laneRenderGame(h, laneRequest(h));
}

/**
 * Choice confirm (OK/5 or selected-row tap): commits the quest immediately
 * via beginSelectConfirm, retains the select wait/body/queue (no pump).
 * The eight paints then run before finishSelectResume on the following
 * scheduled Pack1 event tick (other packs at the phase-0 close paint).
 * @param {any} h
 * @param {number} index
 * @param {string} [expectedId]
 */
function choiceConfirmRow(h, index, expectedId) {
  if (laneMenuOpen(h)) return;
  if (!choiceOwnerLive(h)) return;
  const state = h.c.state.choice;
  const owner = state.choiceOwner;
  const session = laneSession(h);
  if (expectedId !== undefined && expectedId !== null && expectedId !== owner.id) return;
  const token = laneRequest(h);
  // Capture the exact session/owner objects (not just the id string):
  // select ids restart per session generation, so an identical id in a
  // replacement session must never rescue this stale confirm.
  const scheduledSession = session;
  const scheduledOwner = owner;
  if (lanePaintBusy(h)) {
    h.c.state.input.pendingActions.push({
      label: 'choice',
      thunk: () => {
        if (laneSession(h) !== scheduledSession) return;
        if (h.c.state.choice.choiceOwner !== scheduledOwner) return;
        choiceConfirmRow(h, index, expectedId);
      },
    });
    return;
  }
  laneRunAction(h, 'choice', () => {
    if (laneSession(h) !== scheduledSession) return;
    if (h.c.state.choice.choiceOwner !== scheduledOwner) return;
    if (!choiceOwnerLive(h)) return;
    if (h.c.state.choice.choiceOwner.id !== owner.id || laneSession(h) !== session) return;
    const live = session.snapshot();
    if (!live || live.wait !== 'select' || !live.select || live.select.id !== owner.id) return;
    if (live.select.confirmed === true) return;
    const ctrl = h.c.state.choice.choiceOwner.controller.snapshot();
    if (ctrl.phase !== 9 || ctrl.detached === true || ctrl.closed === true) return;
    const target = Number.isInteger(index) ? index : ctrl.selection;
    if (target !== ctrl.selection) return;
    const intent = h.c.state.choice.choiceOwner.controller.handleKey('Enter');
    if (!intent || intent.effect !== 'confirm') return;
    if (intent.id !== owner.id) return;
    session.beginSelectConfirm(intent.index, owner.id);
    // Native OK commits the quest, then tail-calls keyPressedInTextBox
    // (0x37988/0x37990 -> 0x35450). A selected-row tap sends the SAME
    // -5 callback (0x35758..0x35768); up/down does not arm this latch.
    // Keep the input intent on this exact owner/textbox. It is consumed
    // by a subsequent tickTextBox, never by the input callback.
    if (session.gamePack?.id === 1 && session.dialogue) {
      owner.textboxProceed = { textbox: session.dialogue };
    }
    h.c.state.session.lastSnap = session.snapshot();
    laneClearPanelSig(h);
    laneSyncChrome(h);
    // EventMgr_KeyPressed only arms phase8; drawSelect consumes it on the
    // next native Render. An input repaint advances the close one tick early.
    if (session.gamePack?.id !== 1 && !lanePaintBusy(h)) laneRenderGame(h, token);
  });
}

/** Choice key branch (wins over legacy focus + keyContextAllows filter). */
// MainFrame_PointPressed stores the first positive-X point; EventMgr_Render
// consumes it before tickEvent. KeyPressed remains immediate in between.
/**
 * @param {any} h
 * @param {number} x
 * @param {number} y
 * @returns {void}
 */
function queueNativeChoicePoint(h, x, y) {
  const state = h.c.state.choice;
  const session = laneSession(h);
  if (session?.gamePack?.id !== 1 || !choiceOwnerLive(h) || laneMenuOpen(h)
    || h.c.state.minigame.mg || laneMinimapOpen(h) || h.c.state.session.paused) return;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const pending = state.choiceOwner.pendingPoint;
  const patchEnabled = rop1PatchEnabled(h.c, 'ROP1-B20');
  // Approved ROP1-B20 (S06-07): the APK keeps a pending point only while X>0; the port also keeps X=0.
  const blocked = patchEnabled ? pending?.x >= 0 : pending?.x > 0;
  if (blocked) {
    if (patchEnabled && pending?.x === 0) {
      rop1FirePatch(h.c, 'ROP1-B20', 'choice.queueNativeChoicePoint.zeroX', { x, y });
    }
    return;
  }
  state.choiceOwner.pendingPoint = { x, y };
}

/**
 * @param {any} h
 * @param {number} index
 * @param {string} expectedId
 */
function queueNativeChoiceRow(h, index, expectedId) {
  const state = h.c.state.choice;
  if (!choiceOwnerLive(h) || state.choiceOwner.id !== expectedId) return;
  const ctrl = state.choiceOwner.controller.snapshot();
  if (ctrl.phase !== 9 || ctrl.closed === true || ctrl.detached === true) return;
  const row = ctrl.rows.find(/** @type {(value: any) => boolean} */ ((value) => value.index === index));
  if (row) queueNativeChoicePoint(h, row.x + row.w / 2, row.y + row.h / 2);
}

/**
 * True when the live framed body paints its soft-key button (SKIP/MENU).
 * @param {any} h
 * @param {any} liveSnap
 * @returns {boolean}
 */
function choiceButtonDrawn(h, liveSnap) {
  const liveDialogue = liveSnap?.dialogue ?? null;
  const framedBody = liveDialogue !== null && liveDialogue.mode !== 2 && liveDialogue.mode !== 3
    && !(liveDialogue.mode === null && !liveDialogue.face);
  const session = laneSession(h);
  const pagesCache = h.c.state.screen.pagesCache;
  const retiredChoiceTextbox = pagesCache != null
    && pagesCache.textbox === session?.dialogue && pagesCache.nativeTextboxRetired === true;
  return framedBody && !retiredChoiceTextbox;
}

/**
 * Policy-aware right-softkey hit test for the choice owner.
 *
 * // Approved ROP1-B259 (S06-01): phase 0 is a SKIP phase, so the grown drawn-button zone x183..239, y383..399 (SKIP_SOFTKEY_ZONE) applies; the phase-9 choice zone below is x183..239, y383..399 too.
 * // S06-01 (round 25): the grown zone applies only while the framed SKIP button is painted ? the phase0 paint draws 'skip' only when planHudForSnapshot planned 'menu' over a framed (non-centred, non-caption) body that was not retired. Otherwise the pre-B259 Pack-1 zone (Approved ROP1-B145: x198..237, y383..397) applies.
 * // Approved ROP1-B259 (S06-01): the APK tests x198..238 while the MENU CLR button is drawn as a 57x15 box at x183..239, y385..399; Pack 1 grows the phase-9 choice soft-key zone to that drawn button plus the APK's two extra rows above it, x183..239, y383..399 (CHOICE_SOFTKEY_ZONE).
 * // S06-01 (round 25): the grown MENU zone applies only while the framed MENU button is painted (planHudForSnapshot textRight === 'menu' over a non-retired framed body). A choice shown without its MENU button keeps the pre-B259 Pack-1 zone (Approved ROP1-B139: x190..238, y383..398).
 * @param {any} h
 * @param {number} x
 * @param {number} y
 * @param {{ skip?: boolean, buttonDrawn?: boolean }} [options]
 * @returns {boolean}
 */
function choiceSoftkeyHit(h, x, y, options = {}) {
  const skip = options.skip === true;
  const buttonDrawn = options.buttonDrawn !== false;
  const nativeZone = skip ? NATIVE_SKIP_SOFTKEY_ZONE : NATIVE_CHOICE_SOFTKEY_ZONE;
  const nativeHit = pointInZone(x, y, nativeZone);
  if (rop1PatchEnabled(h.c, 'ROP1-B259') && buttonDrawn) {
    const zone = skip ? SKIP_SOFTKEY_ZONE : CHOICE_SOFTKEY_ZONE;
    const hit = pointInZone(x, y, zone);
    if (hit && !nativeHit) {
      rop1FirePatch(h.c, 'ROP1-B259', skip ? 'choice.skipSoftkey.grown' : 'choice.menuSoftkey.grown', { x, y, buttonDrawn });
    }
    return hit;
  }
  const strict = rop1PatchEnabled(h.c, 'ROP1-B145');
  if (skip) {
    const hit = strict ? pointInZone(x, y, SKIP_SOFTKEY_ZONE_NO_BUTTON) : nativeHit;
    if (strict && !hit && nativeHit) {
      rop1FirePatch(h.c, 'ROP1-B145', 'choice.skipSoftkey.strictBounds', { x, y });
    }
    return hit;
  }
  if (rop1PatchEnabled(h.c, 'ROP1-B139')) {
    const hit = pointInZone(x, y, CHOICE_SOFTKEY_ZONE_NO_BUTTON);
    if (hit && !nativeHit) {
      rop1FirePatch(h.c, 'ROP1-B139', 'choice.menuSoftkey.leftEdge', { x, y });
    }
    return hit;
  }
  const hit = strict ? pointInZone(x, y, STRICT_CHOICE_SOFTKEY_ZONE) : nativeHit;
  if (strict && !hit && nativeHit) {
    rop1FirePatch(h.c, 'ROP1-B145', 'choice.menuSoftkey.strictBounds', { x, y });
  }
  return hit;
}

/**
 * Guards shared by both choice-point phases.
 * @param {any} h
 * @param {any} owner
 * @returns {boolean}
 */
function choicePointConsumable(h, owner) {
  const state = h.c.state;
  const session = state.session.session;
  if (session?.gamePack?.id !== 1 || !choiceOwnerLive(h) || state.choice.choiceOwner !== owner) return false;
  if (laneMenuOpen(h) || state.minigame.mg || laneMinimapOpen(h) || state.session.paused) return false;
  return true;
}

/**
 * @param {any} h
 * @param {any} owner
 * @param {any} ctrl
 * @param {{ x: number, y: number }} point
 */
function consumeChoiceSkipPoint(h, owner, ctrl, point) {
  const session = laneSession(h);
  const liveSnap = session.snapshot();
  const buttonDrawn = choiceButtonDrawn(h, liveSnap);
  if (ctrl.id !== owner.id || !choiceSoftkeyHit(h, point.x, point.y, { skip: true, buttonDrawn })) return;
  if (liveSnap.skipping === true) return;
  h.c.api?.unlockAudio?.();
  session.setSkipEvent?.(true);
  h.c.state.session.lastSnap = session.snapshot();
  laneBuildInspector(h);
}

/**
 * @param {any} h
 * @param {any} owner
 * @param {any} ctrl
 * @param {{ x: number, y: number }} point
 */
function consumeChoiceMenuPoint(h, owner, ctrl, point) {
  const session = laneSession(h);
  // EventMgr_checkTouchPoint 0x357f8 tests the softkey on the one
  // Render-owned point, before row hit testing (0x35828).
  const liveSnap = session.snapshot();
  const buttonDrawn = choiceButtonDrawn(h, liveSnap);
  if (choiceSoftkeyHit(h, point.x, point.y, { buttonDrawn })) {
    h.c.api?.unlockAudio?.();
    // EventMgr_checkTouchPoint 0x35788 (0x35810..0x35820) is called from
    // EventMgr_Render 0x39688: GMenuFrame_OnMsgGameMenu(1) 0x3b2b8 runs
    // GMenuFrame_Initialize 0x3b208 (Char/KW/Option init, setSelMenu) and
    // GMenuFrame_SetElementFunc 0x3af28, which installs GMenuFrame_Render
    // 0x3b484 for the NEXT 50 ms tick (MyTimer_setFrameRateMenu 0x56760).
    // The entered EventMgr_Render still runs EventMgr_tickEvent 0x39510,
    // EventMgr_drawMap 0x3786c, EventMgr_drawText and EventMgr_drawSelect
    // 0x35b30 and paints its retiring choice frame. Keep the menu state
    // install, but let gameStep commit it only after this tick's own
    // EventMgr paint; the first GMenuFrame composition is the next tick.
    owner.pendingMenuOpen = { tab: 1, refMode: true, request: laneRequest(h), ownerId: owner.id };
    return;
  }
  const row = choiceTapRow(ctrl, point.x, point.y, rop1PolicyOf(h.c));
  if (row === null) return;
  if (row === ctrl.selection) {
    choiceConfirmRow(h, row, owner.id);
    return;
  }
  if (owner.controller.handleTap(point.x, point.y).effect !== 'select') return;
  session.select.selected = owner.controller.snapshot().selection;
  h.c.state.session.lastSnap = session.snapshot();
  laneBuildInspector(h);
  laneClearPanelSig(h);
  laneSyncChrome(h);
}

/**
 * Consume the one Render-owned native choice point.
 * @param {any} h
 * @returns {void}
 */
function consumeNativeChoicePoint(h) {
  const owner = h.c.state.choice.choiceOwner;
  const point = owner?.pendingPoint;
  if (!point || point.x < 0 || lanePaintBusy(h)) return;
  owner.pendingPoint = null;
  if (!choicePointConsumable(h, owner)) return;
  const ctrl = owner.controller.snapshot();
  if (ctrl.closed === true || ctrl.detached === true) return;
  // Phase0 is no longer a select popup: checkTouchPoint 0x357bc calls
  // checkPointSoftKey, whose '#' dispatch sets skip at 0x379c0 BEFORE
  // tickEvent. Render then holds the eighth frame (0x396b4..0x396c8).
  if (ctrl.phase === 0) {
    consumeChoiceSkipPoint(h, owner, ctrl, point);
    return;
  }
  if (ctrl.phase !== 9) return;
  consumeChoiceMenuPoint(h, owner, ctrl, point);
}

/**
 * @param {any} h
 * @param {string} action
 * @returns {boolean}
 */
function handleChoiceKey(h, action) {
  const session = laneSession(h);
  if (!choiceOwnerLive(h)) return false;
  if (laneMenuOpen(h) || h.c.state.minigame.mg || laneMinimapOpen(h) || h.c.state.session.paused) return false;
  const state = h.c.state.choice;
  const owner = state.choiceOwner;
  let live = null;
  try {
    live = session.snapshot();
  } catch {
    /* expected: a halting VM snapshot rejects choice keys */
    return false;
  }
  if (!live || live.wait !== 'select' || !live.select || live.select.id !== owner.id) return false;
  if (live.select.confirmed === true) return true;
  const ctrl = owner.controller.snapshot();
  if (ctrl.phase !== 9 || ctrl.detached === true || ctrl.closed === true) return true;
  if (action === 'up' || action === 'down') {
    owner.controller.handleKey(action === 'up' ? 'ArrowUp' : 'ArrowDown');
    if (session?.select) session.select.selected = owner.controller.snapshot().selection; // [lane-final] native KeyPressed @0x378fc key_UpDown @0x515f0 cursor move
    h.c.state.session.lastSnap = session.snapshot(); // [lane-final]
    laneBuildInspector(h); // [lane-final]
    laneClearPanelSig(h);
    laneSyncChrome(h);
    // Native choice movement updates state without painting in KeyPressed.
    if (session.gamePack?.id !== 1 && !lanePaintBusy(h)) laneRenderGame(h, laneRequest(h));
    return true;
  }
  if (action === 'confirm') {
    choiceConfirmRow(h, ctrl.selection, owner.id);
    return true;
  }
  return false;
}

/**
 * Choice row hit row (EventMgr_checkTouchSelect @ 0x35670 row loop): the
 * first row whose inclusive rect contains the integer logical point, or
 * null on a gap/margin miss. Pure over the controller snapshot; the canvas
 * tap branch uses it to route a same-row tap to the single confirm path
 * while the controller is still phase 9. Exported as the host regression
 * seam (same predicate and row order as the controller's own loop).
 *
 * Approved ROP1-B145 (S19-01): the APK's MainFrame_isPointInLine 0x4db1c
 * includes y=400 and each zone's x0+len edge; Pack 1 uses strict upper
 * bounds (y380..399, x < x0 + len).
 *
 * @param {any} ctrlSnap
 * @param {number} x
 * @param {number} y
 * @param {any} [policy]
 * @returns {number | null}
 */
export function choiceTapRow(ctrlSnap, x, y, policy = null) {
  const rows = ctrlSnap?.rows;
  if (!Array.isArray(rows)) return null;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const row of rows) {
    if (pointInRowInclusive(x, y, row, policy)) return row.index;
  }
  return null;
}

/**
 * Resolve actual decoded p/RMGM[1] + bitmap font for choice preflight.
 * @param {any} h
 * @returns {Promise<any>}
 */
async function resolveChoiceArt(h) {
  const font = h.c.renderer?.font ?? h.c.state.assets.bitmapFont;
  if (!font || typeof font.drawLine !== 'function') {
    throw new Error('native choice art unavailable: native-bitmap-font');
  }
  let items = null;
  try {
    items = laneChildItems(h, 'p/RMGM');
  } catch {
    throw new Error('native choice art unavailable: p/RMGM[1]');
  }
  const item = Array.isArray(items) ? items[1] ?? null : null;
  if (!item) throw new Error('native choice art unavailable: p/RMGM[1]');
  const decoded = await h.c.renderer?.loadImage?.(item.url, item.format);
  if (decoded === null || decoded === undefined) {
    throw new Error('native choice art unavailable: p/RMGM[1]');
  }
  const rmgm = [];
  rmgm[1] = decoded;
  return { rmgm, font };
}

/**
 * Pre-commit target-context drawable probe for the choice cursor art
 * (pure helper over ctx+art; zero visible writes by construction).
 * @param {any} targetRenderer
 * @param {any} assets
 */
function probeChoiceDrawable(targetRenderer, assets) {
  return probeDrawableOnContext(targetRenderer?.ctx, assets?.rmgm?.[1]);
}

/**
 * Exact receipt validation for a prepared choice frame: actual session
 * object, current request generation, paint ownership, live VM select id,
 * and controller id/phase/selection must all match the captured values.
 * Called before asynchronous preparation, after it, and immediately
 * before commit and tick.
 * @param {any} h
 * @param {any} owner
 * @param {number} phase
 * @param {number} selection
 * @param {number} token
 * @returns {boolean}
 */
function choiceReceiptCurrent(h, owner, phase, selection, token) {
  const session = laneSession(h);
  if (!isSameOwnerSession(owner?.session, session)) return false;
  if (!laneGateCurrent(h, token)) return false;
  if (!lanePaintIsOwner(h, token)) return false;
  let live = null;
  try {
    live = session.snapshot();
  } catch {
    /* expected: a halting VM snapshot fails the receipt */
    return false;
  }
  let cur = null;
  try {
    cur = owner.controller.snapshot();
  } catch {
    /* expected: a detached controller fails the receipt */
    return false;
  }
  return isSameChoiceReceipt(live, cur, owner.id, phase, selection);
}

/* ===== GO / credits / ranking / exit terminal ===== */

/**
 * @param {any} h
 * @param {any} ref
 * @returns {number}
 */
function terminalNoteSessionRef(h, ref) {
  const state = h.c.state.terminal;
  if (ref !== state.terminalSessionRef) {
    state.terminalSessionRef = ref;
    state.terminalSessionToken += 1;
  }
  return state.terminalSessionToken;
}

/**
 * @param {any} h
 * @param {string} reason
 */
function destroyTerminalGo(h, reason) {
  void reason;
  const state = h.c.state.terminal;
  if (state.terminalGo) {
    try { state.terminalGo.controller.destroy(); } catch { /* expected: terminal teardown is best-effort */ }
    state.terminalGo = null;
  }
}

/**
 * @param {any} h
 * @param {string} reason
 */
function destroyTerminalCredits(h, reason) {
  void reason;
  const state = h.c.state.terminal;
  if (state.terminalCredits) {
    try { state.terminalCredits.controller.destroy(); } catch { /* expected: terminal teardown is best-effort */ }
    state.terminalCredits = null;
  }
}

/**
 * @param {any} h
 * @param {string} reason
 */
function destroyTerminalPresentations(h, reason) {
  destroyTerminalGo(h, reason);
  destroyTerminalCredits(h, reason);
}

/** @param {any} h */
function terminalOwnsCanvas(h) {
  const state = h.c.state;
  if (state.screen.screen !== 'game' || !state.session.session || state.session.halt) return false;
  const wait = state.session.lastSnap?.wait ?? null;
  if (wait !== 'gameover' && wait !== 'credits') return false;
  if (wait === 'gameover') {
    return state.terminal.terminalGo !== null && state.terminal.terminalGo.sessionRef === state.session.session;
  }
  return state.terminal.terminalCredits !== null
    && state.terminal.terminalCredits.sessionRef === state.session.session;
}

/**
 * Loader10/loader5 typed terminal ingress (credits/menu handoffs).
 * @param {any} session
 * @param {any} lastSnap
 * @returns {boolean}
 */
function typedLoaderTerminalPending(session, lastSnap) {
  if (session.gamePack?.id !== 1 || session.wait !== 'loader') return false;
  const pending = lastSnap.pendingLoader;
  const live = session.pendingLoader;
  const credits = pending?.kind === 10 && live?.kind === 10
    && pending.reason === 'gameover-credits' && live.reason === 'gameover-credits'
    && pending.gameOverId === 2 && live.gameOverId === 2;
  const menu = pending?.kind === 5 && live?.kind === 5
    && pending.reason === live.reason && pending.gameOverId === live.gameOverId
    && ((pending.reason === 'gameover-menu' && pending.gameOverId === 3)
      || (pending.reason === 'credits-menu' && pending.gameOverId === 2));
  return (credits || menu)
    && pending.originMapId === session.mapId && live.originMapId === session.mapId
    && lastSnap.mapId === session.mapId;
}

/**
 * @param {any} lastSnap
 * @returns {boolean}
 */
function typedGameOverPending(lastSnap) {
  const pending = lastSnap.pendingRequest;
  return !!pending && pending.type === 'gameover'
    && Number.isInteger(pending.id) && pending.id >= 0 && pending.id <= 3;
}

/**
 * @param {any} lastSnap
 * @returns {boolean}
 */
function typedCreditsPending(lastSnap) {
  const pending = lastSnap.pendingRequest;
  return !!pending && pending.type === 'credits';
}

/** True while the live snapshot carries an actual typed terminal wait,
 *  even before the presentation owner/preflight is published. Narrow:
 *  only exact typed gameover (kind 0..3), credits or its loader10 counts.
 * @param {any} h
 * @returns {boolean}
 */
function hasTypedTerminalPending(h) {
  const state = h.c.state;
  const session = state.session.session;
  const lastSnap = state.session.lastSnap;
  if (state.screen.screen !== 'game' || !session || state.session.halt || !lastSnap) return false;
  if (lastSnap.wait === 'loader') return typedLoaderTerminalPending(session, lastSnap);
  if (lastSnap.wait === 'gameover') return typedGameOverPending(lastSnap);
  if (lastSnap.wait === 'credits') return typedCreditsPending(lastSnap);
  return false;
}

/**
 * True while a terminal owns the canvas: session-replacement entries must refuse.
 * @param {any} h
 * @returns {boolean}
 */
function terminalBlocksSessionReplacement(h) {
  if (terminalOwnsCanvas(h)) return true;
  // Cover the actual typed GO/credits ingress before an owner/preflight
  // exists (first synchronous ensure* call observes no owner yet). The
  // legitimate internal typed completion (terminalInternalCompleting) is
  // never a bypass here: it runs while the wait is still terminal, so
  // replacement stays blocked until the resolver actually leaves the wait.
  return hasTypedTerminalPending(h);
}

/**
 * Readonly current terminal identity for receipt validation, captured
 * atomically with the snapshot and receipts in the inspector. Null when
 * no terminal owns the canvas. `paintSerial` is the current successful
 * paint serial (0 before the new owner's first paint, so older receipts
 * with the same map/kind fail).
 * @param {any} h
 * @returns {any}
 */
function currentTerminalIdentity(h) {
  const state = h.c.state;
  if (!terminalOwnsCanvas(h)) return null;
  if (state.session.lastSnap?.wait === 'gameover' && state.terminal.terminalGo) {
    const owner = state.terminal.terminalGo;
    const st = owner.controller.state;
    return Object.freeze({
      family: 'gameover',
      kind: owner.kind,
      mapId: owner.mapId,
      wait: 'gameover',
      pending: state.session.lastSnap?.pendingRequest ? { ...state.session.lastSnap.pendingRequest } : null,
      sessionToken: owner.sessionToken,
      request: owner.token,
      occurrence: owner.occurrenceBound,
      revision: st.revision,
      generation: st.generation,
      paintSerial: owner.paintSerial,
    });
  }
  if (state.session.lastSnap?.wait === 'credits' && state.terminal.terminalCredits) {
    const owner = state.terminal.terminalCredits;
    const st = owner.controller.state;
    return Object.freeze({
      family: 'credits',
      kind: null,
      mapId: owner.mapId,
      wait: 'credits',
      pending: state.session.lastSnap?.pendingRequest ? { ...state.session.lastSnap.pendingRequest } : null,
      sessionToken: owner.sessionToken,
      request: owner.token,
      occurrence: owner.occurrenceBound,
      revision: st.revision,
      generation: st.generation,
      paintSerial: owner.paintSerial,
      // Readonly inspector-only diagnostics (phase/y/counter): never a
      // visual proof substitute; the receipt + snapshot stay normative.
      phase: st.phase,
      y: st.y,
      counter: st.counter,
    });
  }
  return null;
}

/** @param {any} h @param {any} receipt */
function pushTerminalReceipt(h, receipt) {
  const state = h.c.state.terminal;
  state.lastTerminalReceipts = [...state.lastTerminalReceipts.slice(-19), receipt];
}

/** @param {any} c @param {any} frameWrap */
function ensureRankingLayer(c, frameWrap) {
  const doc = docOf(c);
  if (!doc || !frameWrap) return null;
  let layer = doc.getElementById('native-ranking-layer');
  if (!layer) {
    layer = doc.createElement('div');
    layer.id = 'native-ranking-layer';
    layer.hidden = true;
    frameWrap.append(layer);
  }
  return layer;
}

/** @param {any} c @param {any} frameWrap */
function ensureExitLayer(c, frameWrap) {
  const doc = docOf(c);
  if (!doc || !frameWrap) return null;
  let layer = doc.getElementById('native-exit-layer');
  if (!layer) {
    layer = doc.createElement('div');
    layer.id = 'native-exit-layer';
    layer.hidden = true;
    frameWrap.append(layer);
  }
  return layer;
}

/**
 * @param {any} h
 * @param {string} reason
 */
function closeRankingOverlay(h, reason) {
  void reason;
  const state = h.c.state.terminal;
  if (state.rankingOverlay) {
    try { state.rankingOverlay.mount.unmount(); } catch { /* expected: overlay teardown is best-effort */ }
    try {
      const layer = ensureRankingLayer(h.c, h.c.dom?.frameWrap ?? null);
      if (layer) layer.hidden = true;
    } catch { /* expected: overlay teardown is best-effort */ }
    state.rankingOverlay = null;
    laneClearPanelSig(h);
  }
}

/**
 * @param {any} h
 * @param {string} reason
 */
function closeExitOverlay(h, reason) {
  void reason;
  const state = h.c.state.terminal;
  if (state.exitOverlay) {
    try { state.exitOverlay.mount.unmount(); } catch { /* expected: overlay teardown is best-effort */ }
    try {
      const layer = ensureExitLayer(h.c, h.c.dom?.frameWrap ?? null);
      if (layer) layer.hidden = true;
    } catch { /* expected: overlay teardown is best-effort */ }
    state.exitOverlay = null;
    laneClearPanelSig(h);
  }
}

/**
 * Resolve GO image groups for one kind (throws on missing art, zero writes).
 * @param {any} h
 * @param {any} kind
 * @returns {Promise<any>}
 */
async function resolveGameOverAssets(h, kind) {
  const renderer = h.c.renderer;
  /** @type {(name: string) => Promise<any>} */
  const loadGroup = async (name) => {
    const items = laneChildItems(h, name);
    const out = await h.c.api?.loadMenuImagesBounded?.(items ?? [], /** @type {(item: any) => any} */ ((item) => renderer.loadImage(item.url, item.format)));
    if (!out || out.length === 0) throw new Error(`native gameover art unavailable: ${name}`);
    for (const img of out) {
      if (!img) throw new Error(`native gameover art unavailable: ${name}`);
    }
    return out;
  };
  if (kind === 2) {
    const [rem1, rem2] = await Promise.all([loadGroup('s/REM1'), loadGroup('s/REM2')]);
    return { rem1, rem2, rec0: null, rem0: null, 'rec1-rem1': rem1, 'rec1-rem2': rem2 };
  }
  const [rem0] = await Promise.all([loadGroup('s/REM0')]);
  const rec0entry = h.c.state.assets.sprites?.get('s/REC0') ?? null;
  if (!rec0entry || !rec0entry.parsed) throw new Error('native gameover art unavailable: s/REC0');
  return { rem0, rem1: null, rem2: null, rec0: rem0, 'rec1-rem1': null, 'rec1-rem2': null };
}

/**
 * Bank the happy-end playtime once per owner and write the local clear.
 * @param {any} h
 * @param {any} owner
 * @param {any} loaderProcess
 * @returns {any}
 */
function initializeGameOverOwner(h, owner, loaderProcess) {
  if (!loaderProcess || owner.loaderInitialized) return owner;
  owner.loaderInitialized = true;
  // GameOver_load 0x3e694 -> Network_AfterHappyEnd 0x573d8 runs in loader9
  // Process, never in GameOver_OnMsgOpen's reservation frame: 0x573dc reads
  // local rankings first, then 0x573e8 pauses/banks playtime before sorting.
  if (lanePackId(h) !== 1 || owner.kind !== 2) return owner;
  const timers = h.c.state.timers;
  let playtimeBanked = false;
  const bankHappyEndPlaytime = () => {
    if (playtimeBanked) return timers.playtimeMs;
    playtimeBanked = true;
    const wall = playtimeNow(h);
    if (!timers.retainedNativePlaytimePaused && typeof timers.lastPlaytimeTick === 'number' && timers.lastPlaytimeTick) {
      timers.playtimeMs += Math.max(0, wall - timers.lastPlaytimeTick);
    }
    timers.lastPlaytimeTick = wall;
    timers.retainedNativePlaytimePaused = true;
    return timers.playtimeMs;
  };
  if (!owner.happyEndClearRecorded) {
    owner.happyEndClearRecorded = true;
    const capEnabled = rop1PatchEnabled(h.c, 'ROP1-B239');
    if (capEnabled) {
      rop1FirePatch(h.c, 'ROP1-B239', 'terminal.ensureGameOverOwner.maxRankSeconds', {
        maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS,
      });
    }
    try {
      recordHappyEndClear(() => localStorage, timers.playtimeMs, {
        // Approved ROP1-B239 (S15-06): the APK's GameFrame_PlaytimeForRank 0x3c4c0 limit 359999000 is milliseconds but Network_SortMyRank 0x57180 passes seconds, so the clear record is never capped; the port caps it at 359999 s.
        maxRankSeconds: capEnabled ? PACK1_NATIVE_MAX_RANK_SECONDS : Number.MAX_SAFE_INTEGER,
        nativeRankSlots: true,
        nativeRankOwner: globalThis,
        samplePlaytimeMs: /** @type {any} */ (bankHappyEndPlaytime),
        policy: rop1PolicyOf(h.c),
      });
    } catch (error) {
      // S15-V01 (round 28): the APK happy-end rank write (Network_WriteMyRank 0x57238) ignores a failed write silently; keep #status unchanged (developer console only).
      laneWarn(h, `클리어 기록 저장 실패: ${/** @type {any} */ (error).message}`);
    } finally {
      bankHappyEndPlaytime();
    }
  } else {
    bankHappyEndPlaytime();
  }
  return owner;
}

/**
 * Publish one GO owner for the live pending kind and kick off its preflight.
 * @param {any} h
 * @param {any} identity
 * @returns {any}
 */
function createGameOverOwner(h, identity) {
  const { kind, loaderProcess, occurrence, sessionToken, mapId, liveSession, liveToken } = identity;
  const sprites = h.c.state.assets.sprites;
  /** @type {any} */
  let controller;
  try {
    controller = createNativeGameOver({
      kind,
      rec0MaxFrames: 36,
      // The sky sprites store the resolved REC1 draw frame + 1, so their
      // counters wrap using the loaded sequence rather than growing forever.
      rec1MaxFrames: lanePackId(h) === 1 && kind === 2
        ? (sprites?.get('s/REC1')?.parsed?.sequences?.[1]?.frameCount ?? null)
        : null,
      onComplete: () => {
        // Arm only: the deferred drain invokes the typed resolver exactly
        // once AFTER the current paint boundary is released, with the
        // owner still held. Never resolve inside the paint hold (the
        // runAction would queue and the owner would be nulled early,
        // restarting the GO on the next frame).
        const armed = h.c.state.terminal.terminalGo;
        if (armed === null || armed.controller !== controller) return;
        if (armed.completionArmed) return;
        if (laneSession(h) !== liveSession || !laneGateCurrent(h, liveToken)) return;
        let live;
        try { live = laneSession(h).snapshot(); } catch { /* expected: a halting VM snapshot cannot arm completion */ return; }
        if (live.wait !== 'gameover' || live.pendingRequest?.type !== 'gameover' || live.pendingRequest?.id !== kind) return;
        if (!armed.hasPainted) return; // requires a successful native last frame first
        armed.completionArmed = { kind, sessionRef: liveSession, token: liveToken, occurrence };
      },
    });
  } catch (error) {
    laneNotify(h, `게임 오버 연출을 시작할 수 없습니다: ${/** @type {any} */ (error).message}`);
    return null;
  }
  const owner = {
    controller, kind, sessionRef: liveSession, sessionToken,
    occurrenceBound: occurrence, mapId, token: liveToken,
    assets: null, ready: false, lastTick: 0, paintSerial: 0,
    hasPainted: false, completionArmed: null, failed: false,
    happyEndClearRecorded: false, retainedPlan: null, preflight: null,
  };
  // Owner identity is published BEFORE real preflight validation starts,
  // so the async check below never observes a stale self.
  h.c.state.terminal.terminalGo = owner;
  initializeGameOverOwner(h, owner, loaderProcess);
  owner.preflight = /** @type {any} */ (gameOverPreflight(h, owner, liveSession, liveToken));
  return owner;
}

/**
 * @param {any} h
 * @param {any} owner
 * @param {any} liveSession
 * @param {number} liveToken
 */
async function gameOverPreflight(h, owner, liveSession, liveToken) {
  try {
    const assets = await resolveGameOverAssets(h, owner.kind);
    if (h.c.state.terminal.terminalGo !== owner) return 'stale';
    if (laneSession(h) !== liveSession || !laneGateCurrent(h, liveToken)) return 'stale';
    // Validate sprite entries before any step/paint.
    const sprites = h.c.state.assets.sprites;
    if (owner.kind === 2) {
      const rec1 = sprites?.get('s/REC1');
      if (!rec1 || !rec1.parsed) throw new Error('native gameover art unavailable: s/REC1');
    } else {
      const rec0 = sprites?.get('s/REC0');
      if (!rec0 || !rec0.parsed) throw new Error('native gameover art unavailable: s/REC0');
    }
    owner.assets = assets;
    owner.ready = true;
    return 'ready';
  } catch (error) {
    if (h.c.state.terminal.terminalGo === owner) {
      owner.ready = false;
      laneNotify(h, `게임 오버 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    }
    return 'failed';
  }
}

/**
 * Ensure the single GO owner for the live pending gameover.
 * @param {any} h
 * @param {any} [options]
 * @returns {any}
 */
function ensureGameOverOwner(h, options = {}) {
  const { loaderProcess = true } = options;
  const state = h.c.state;
  const session = state.session.session;
  const lastSnap = state.session.lastSnap;
  if (state.screen.screen !== 'game' || !session || state.session.halt || !lastSnap) return null;
  if (lastSnap.wait !== 'gameover') {
    if (state.terminal.terminalGo) destroyTerminalGo(h, 'wait-left-gameover');
    return null;
  }
  const pending = lastSnap.pendingRequest;
  if (!pending || pending.type !== 'gameover' || !Number.isInteger(pending.id) || pending.id < 0 || pending.id > 3) {
    if (state.terminal.terminalGo) destroyTerminalGo(h, 'bad-pending');
    return null;
  }
  terminalNoteSessionRef(h, session);
  if (state.terminal.terminalCredits) destroyTerminalCredits(h, 'gameover-takes-over');
  const kind = pending.id;
  if (state.terminal.terminalGo && state.terminal.terminalGo.sessionRef === session
    && state.terminal.terminalGo.kind === kind
    && state.terminal.terminalGo.mapId === (lastSnap.mapId ?? null)
    && state.terminal.terminalGo.occurrenceBound === state.terminal.terminalOccurrence) {
    return initializeGameOverOwner(h, state.terminal.terminalGo, loaderProcess);
  }
  destroyTerminalGo(h, 'replaced-occurrence');
  state.terminal.terminalOccurrence += 1;
  return createGameOverOwner(h, {
    kind,
    loaderProcess,
    occurrence: state.terminal.terminalOccurrence,
    sessionToken: state.terminal.terminalSessionToken,
    mapId: lastSnap.mapId ?? null,
    liveSession: session,
    liveToken: state.session.request,
  });
}

/**
 * Publish the credits owner and its completion/preflight closures.
 * @param {any} h
 * @param {any} identity
 * @returns {any}
 */
function createCreditsOwner(h, identity) {
  const { occurrence, sessionToken, mapId, liveSession, liveToken } = identity;
  /** @type {any} */
  let controller;
  try {
    controller = createNativeCredits({
      linked: h.c.state.assets.linkedText,
      onComplete: () => {
        // Arm only: the deferred drain calls the menu boundary exactly
        // once AFTER the painted fade commit, with the owner still held.
        const armed = h.c.state.terminal.terminalCredits;
        if (armed === null || armed.controller !== controller) return;
        if (armed.completionArmed) return;
        if (laneSession(h) !== liveSession || !laneGateCurrent(h, liveToken)) return;
        let live;
        try { live = laneSession(h).snapshot(); } catch { /* expected: a halting VM snapshot cannot arm completion */ return; }
        if (live.wait !== 'credits') return;
        if (!armed.hasPainted) return; // requires the visible counter10 fade first
        armed.completionArmed = { sessionRef: liveSession, token: liveToken, occurrence };
      },
      onBgmIntent: () => {
        // BGM7 through the existing track owner (no duplicate player).
        try { h.c.api?.ensureTrack?.('bgm:7', liveToken); } catch { /* expected: audio gestures may be blocked */ }
      },
    });
  } catch (error) {
    laneNotify(h, `엔딩 크레딧을 시작할 수 없습니다: ${/** @type {any} */ (error).message}`);
    return null;
  }
  const owner = {
    controller, sessionRef: liveSession, sessionToken,
    occurrenceBound: occurrence, mapId, token: liveToken,
    ready: false, lastTick: 0, paintSerial: 0,
    hasPainted: false, completionArmed: null, failed: false,
    retainedPlan: null, preflight: null,
  };
  // Owner identity is published BEFORE real preflight validation starts.
  h.c.state.terminal.terminalCredits = owner;
  owner.preflight = /** @type {any} */ (creditsPreflight(h, owner, liveSession, liveToken));
  return owner;
}

/**
 * @param {any} h
 * @param {any} owner
 * @param {any} liveSession
 * @param {number} liveToken
 */
async function creditsPreflight(h, owner, liveSession, liveToken) {
  try {
    if (!h.c.renderer?.font || typeof h.c.renderer.font.drawGlyph !== 'function') {
      throw new Error('recovered bitmap font required for credits text');
    }
    // Validate exact linked texts before any step/paint.
    const linked = h.c.state.assets.linkedText;
    const roll = getLinkedText(linked, 'credits', 0);
    const end = getLinkedText(linked, 'credits', 1);
    if (typeof roll !== 'string' || roll.length === 0) throw new Error('credits roll text missing');
    if (typeof end !== 'string' || end.length === 0) throw new Error('THE END text missing');
    // Native GameOver_StepLoad 0x3e250..0x3e260 prepares/plays BG07 before
    // Credits_Render. The browser clip prepares asynchronously: await the
    // frame load barrier before declaring credits ready to step/paint.
    const awaitLoad = h.c.api?.awaitNativeFrameLoad;
    const barrier = h.c.api?.nativeFrameLoadBarrier;
    const load = typeof awaitLoad === 'function'
      ? awaitLoad(liveSession, liveToken)
      : (typeof barrier === 'function' ? barrier(liveSession, liveToken) : null);
    if (load) await Promise.resolve(load).catch(() => undefined);
    if (h.c.state.terminal.terminalCredits !== owner) return 'stale';
    if (laneSession(h) !== liveSession || !laneGateCurrent(h, liveToken)) return 'stale';
    owner.ready = true;
    return 'ready';
  } catch (error) {
    if (h.c.state.terminal.terminalCredits === owner) {
      owner.ready = false;
      laneNotify(h, `엔딩 크레딧 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    }
    return 'failed';
  }
}

/**
 * Ensure the single credits owner for the live credits wait.
 * @param {any} h
 * @returns {any}
 */
function ensureCreditsOwner(h) {
  const state = h.c.state;
  const session = state.session.session;
  const lastSnap = state.session.lastSnap;
  if (state.screen.screen !== 'game' || !session || state.session.halt || !lastSnap) return null;
  if (lastSnap.wait !== 'credits') {
    if (state.terminal.terminalCredits) destroyTerminalCredits(h, 'wait-left-credits');
    return null;
  }
  terminalNoteSessionRef(h, session);
  if (state.terminal.terminalGo) destroyTerminalGo(h, 'credits-takes-over');
  if (state.terminal.terminalCredits && state.terminal.terminalCredits.sessionRef === session
    && state.terminal.terminalCredits.mapId === (lastSnap.mapId ?? null)
    && state.terminal.terminalCredits.occurrenceBound === state.terminal.terminalOccurrence) {
    return state.terminal.terminalCredits;
  }
  destroyTerminalCredits(h, 'replaced-occurrence');
  state.terminal.terminalOccurrence += 1;
  if (!state.assets.linkedText) {
    laneNotify(h, '엔딩 크레딧 자료가 부족합니다: linked text missing');
    return null;
  }
  return createCreditsOwner(h, {
    occurrence: state.terminal.terminalOccurrence,
    sessionToken: state.terminal.terminalSessionToken,
    mapId: lastSnap.mapId ?? null,
    liveSession: session,
    liveToken: state.session.request,
  });
}

/**
 * All identity/retained/cadence guards for one GO retry.
 * @param {any} h
 * @param {any} owner
 * @param {number} now
 * @returns {boolean}
 */
function gameOverRetryDue(h, owner, now) {
  const state = h.c.state;
  if (state.terminal.terminalGo !== owner) return false; // destroyed/replaced: zero effects
  if (state.session.session !== owner.sessionRef) return false;
  if (!laneGateCurrent(h, owner.token) || state.session.request !== owner.token) return false;
  if (!owner.ready || owner.completionArmed) return false;
  if (!owner.retainedPlan || !owner.retainedDisplay) return false; // plan-build fault: stay failed
  let live;
  try { live = state.session.session.snapshot(); } catch { /* expected: a halting VM snapshot keeps the frame failed */ return false; }
  if (live.wait !== 'gameover' || live.pendingRequest?.type !== 'gameover'
    || live.pendingRequest?.id !== owner.kind) return false;
  if ((live.mapId ?? null) !== owner.mapId) return false;
  const cur = owner.controller.state;
  if (owner.retainedPlan.owner !== cur.owner || owner.retainedPlan.revision !== cur.revision) return false;
  if (now - owner.lastTick < state.options.gameTickMs) return false; // bounded cadence, never hot loop
  return true;
}

/**
 * Game-over paint via the Draw-List IR on fb565, legacy painter otherwise.
 * @param {any} facade
 * @param {any} assets
 * @param {any} stagedPlan
 * @param {boolean} nativeAlpha
 * @returns {string}
 */
function paintGameOverSurface(facade, assets, stagedPlan, nativeAlpha) {
  if (facade?.fb?.kind === 'rop1-fb565' && typeof facade.executeUiDrawList === 'function') {
    facade.executeUiDrawList(gameOverPlanToDrawList(stagedPlan, assets, facade.font));
    return 'painted';
  }
  return paintGameOverPlan(facade, assets, stagedPlan, { nativeAlpha });
}

/**
 * Credits paint via the Draw-List IR on fb565, legacy painter otherwise.
 * @param {any} facade
 * @param {any} assets
 * @param {any} stagedPlan
 * @param {boolean} nativeAlpha
 * @returns {string}
 */
function paintCreditsSurface(facade, assets, stagedPlan, nativeAlpha) {
  if (facade?.fb?.kind === 'rop1-fb565' && typeof facade.executeUiDrawList === 'function') {
    facade.executeUiDrawList(creditsPlanToDrawList(stagedPlan, facade.font));
    return 'painted';
  }
  return paintCreditsPlan(facade, assets, stagedPlan, { nativeAlpha });
}

/**
 * Title-menu paint via the Draw-List IR on fb565, legacy painter otherwise.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @param {any} [opts]
 * @returns {string}
 */
function paintTitleMenuSurface(renderer, assets, plan, opts = {}) {
  if (renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.executeUiDrawList === 'function') {
    renderer.executeUiDrawList(menuPlanToDrawList(plan, assets, renderer.font, opts));
    return 'painted';
  }
  return paintMenuPlan(renderer, assets, plan, opts);
}

/**
 * Network paint via a staged Draw-List on fb565, legacy guarded paint
 * otherwise. Mirrors `prepareAndPaintNetwork`: assets resolve first,
 * then the LIVE owner/plan is rechecked before any write. A staged
 * failure is rethrown (with its original error) so
 * `paintRankingOverlay` keeps its exact `laneNotify`/stale handling
 * instead of silently returning `'failed'`.
 * @param {any} h
 * @param {any} overlay
 * @param {any} plan
 * @param {() => boolean} ownerCurrent
 * @returns {Promise<string>}
 */
async function prepareAndPaintNetworkSurface(h, overlay, plan, ownerCurrent) {
  const renderer = h.c.renderer;
  const pack1 = lanePackId(h) === 1;
  const controller = overlay?.controller;
  const getCurrent = () => (!pack1 || ownerCurrent() ? controller?.state ?? null : null);
  if (!(renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.executeDrawListOn === 'function')) {
    return prepareAndPaintNetwork(renderer, () => rankingArt(h), plan, getCurrent);
  }
  const assets = await rankingArt(h);
  const current = getCurrent();
  if (!plan || typeof plan.owner !== 'object' || !current
    || plan.owner !== current.owner || plan.revision !== current.revision) return 'stale';
  let paintError = null;
  const status = stageAndCommitTerminalPlan(
    renderer,
    assets,
    plan,
    /** @type {(facade: any, a: any, p: any) => any} */ ((facade, a, p) => {
      try {
        return facade.executeUiDrawList(networkPlanToDrawList(p, a, facade.font));
      } catch (error) {
        paintError = error;
        throw error;
      }
    }),
    () => ownerCurrent(),
  );
  if (status === 'failed') throw paintError ?? new Error('native-network-render: terminal paint failed');
  return status;
}

/**
 * Retry the SAME retained GO frame under the SAME live owner.
 * No controller.step, no receipt, no typed callback, no frame skip.
 * Returns true when the failed branch was handled (caller returns).
 * @param {any} h
 * @param {number} now
 * @param {any} owner
 */
function retryGameOverOwner(h, now, owner) {
  const state = h.c.state;
  if (!gameOverRetryDue(h, owner, now)) return true;
  owner.lastTick = now;
  const plan = owner.retainedPlan;
  const retained = owner.retainedDisplay;
  const status = stageAndCommitTerminalPlan(
    h.c.renderer,
    owner.assets,
    plan,
    /** @type {(facade: any, assets: any, stagedPlan: any) => any} */ ((facade, assets, stagedPlan) => paintGameOverSurface(facade, assets, stagedPlan, lanePackId(h) === 1)),
    () => {
      if (h.c.state.terminal.terminalGo !== owner) return false;
      if (laneSession(h) !== owner.sessionRef || !laneGateCurrent(h, owner.token) || state.session.request !== owner.token) return false;
      const latest = owner.controller.state;
      if (plan.owner !== latest.owner || plan.revision !== latest.revision) return false;
      return true;
    },
  );
  if (status === 'stale') return true; // superseded: keep retained, zero writes
  if (status !== 'painted') return true; // still failing: keep failed, silent (no notify storm)
  owner.paintSerial += 1;
  owner.hasPainted = true;
  try {
    const snap = state.session.session.snapshot();
    pushTerminalReceipt(h, createTerminalReceipt({
      family: 'gameover', kind: owner.kind, nativeState: retained.display.nativeState,
      revision: retained.display.revision, generation: retained.display.generation,
      sessionToken: owner.sessionToken, request: owner.token,
      occurrence: owner.occurrenceBound, paintSerial: owner.paintSerial,
      mapId: snap.mapId ?? null, wait: 'gameover',
      pending: snap.pendingRequest ? { ...snap.pendingRequest } : { type: 'gameover', id: owner.kind },
    }));
  } catch { /* expected: terminal receipt is best-effort evidence */ }
  if (retained.completed === true && !owner.completionArmed) {
    owner.completionArmed = {
      kind: owner.kind, sessionRef: owner.sessionRef,
      token: owner.token, occurrence: owner.occurrenceBound,
    };
  }
  owner.retainedPlan = null;
  owner.retainedDisplay = null;
  owner.failed = false;
  laneBuildInspector(h);
  return true;
}

/**
 * Advance the shared native frame counter; the separate flashlight phase is
 * the Approved ROP1-B234 correction and is skipped in strict-original.
 * @param {any} h
 */
function advanceTerminalGameFrame(h) {
  if (laneSession(h)?.gamePack?.id !== 1) return;
  const screen = h.c.state.screen;
  const wrapped = screen.gameFrame > 1000;
  screen.gameFrame = wrapped ? 0 : screen.gameFrame + 1;
  if (!rop1PatchEnabled(h.c, 'ROP1-B234')) return;
  screen.flashlightPhase = ((typeof screen.flashlightPhase === 'number' ? screen.flashlightPhase : 0) + 1) & 3; // Approved ROP1-B234 (S18-V03): advance with the counter.
  if (wrapped) {
    rop1FirePatch(h.c, 'ROP1-B234', 'terminal.advanceGameFrame.wrap', {
      gameFrame: screen.gameFrame,
      flashlightPhase: screen.flashlightPhase,
    }, true);
  }
}

/**
 * Mirror the sky sprite counter into the title blink tick (ROP1-B242).
 * @param {any} h
 * @param {any} owner
 */
function syncHappyEndTitleFrame(h, owner) {
  if (lanePackId(h) !== 1 || owner.kind !== 2) return;
  const screen = h.c.state.screen;
  const nextFrame = owner.controller.state.skyFrameREM2;
  screen.titleFrame = nextFrame;
  if (!rop1PatchEnabled(h.c, 'ROP1-B242')) return;
  // Approved ROP1-B242 (S07-01): the prompt tick follows the shared title/sky counter when it is restored mid-cycle.
  if (screen.titleBlinkTick !== nextFrame) {
    rop1FirePatch(h.c, 'ROP1-B242', 'terminal.stepGameOverOwner.blinkTick', { titleBlinkTick: nextFrame }, true);
  }
  screen.titleBlinkTick = nextFrame;
}

/** @param {any} owner */
function armGameOverCompletion(owner) {
  if (owner.completionArmed) return;
  owner.completionArmed = {
    kind: owner.kind, sessionRef: owner.sessionRef,
    token: owner.token, occurrence: owner.occurrenceBound,
  };
}

/**
 * @param {any} h
 * @param {any} owner
 * @param {number} now
 * @param {boolean} sharedFrame
 * @returns {boolean}
 */
function gameOverStepDue(h, owner, now, sharedFrame) {
  const state = h.c.state;
  if (owner.sessionRef !== state.session.session) return false;
  if (sharedFrame) return true;
  return now - owner.lastTick >= state.options.gameTickMs;
}

/**
 * Commit one drawn GO frame and its receipt.
 * @param {any} h
 * @param {any} owner
 * @param {any} result
 */
function commitGameOverStep(h, owner, result) {
  const state = h.c.state;
  let plan;
  try {
    plan = gameOverPlan(result.display, {
      rec0: state.assets.sprites?.get('s/REC0') ?? undefined,
      rec1: state.assets.sprites?.get('s/REC1') ?? undefined,
    });
  } catch (error) {
    owner.failed = true; // bounded freeze: never skip to later frames
    owner.retainedPlan = null;
    owner.retainedDisplay = null;
    laneNotify(h, `게임 오버 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return;
  }
  const status = stageAndCommitTerminalPlan(
    h.c.renderer,
    owner.assets,
    plan,
    /** @type {(facade: any, assets: any, stagedPlan: any) => any} */ ((facade, assets, stagedPlan) => paintGameOverSurface(facade, assets, stagedPlan, lanePackId(h) === 1)),
    () => {
      if (h.c.state.terminal.terminalGo !== owner) return false;
      if (laneSession(h) !== owner.sessionRef || !laneGateCurrent(h, owner.token)) return false;
      const cur = owner.controller.state;
      if (plan.owner !== cur.owner || plan.revision !== cur.revision) return false;
      return true;
    },
  );
  if (status === 'stale') return; // superseded: commit nothing, advance nothing
  if (status !== 'painted') {
    owner.failed = true; // late throw: visible frame untouched, retain SAME frame
    owner.retainedPlan = plan;
    owner.retainedDisplay = { display: result.display, completed: result.completed === true };
    laneNotify(h, '게임 오버 자료가 부족합니다: terminal paint failed');
    return;
  }
  owner.paintSerial += 1;
  owner.hasPainted = true;
  try {
    const snap = state.session.session.snapshot();
    pushTerminalReceipt(h, createTerminalReceipt({
      family: 'gameover', kind: owner.kind, nativeState: result.display.nativeState,
      revision: result.display.revision, generation: result.display.generation,
      sessionToken: owner.sessionToken, request: owner.token,
      occurrence: owner.occurrenceBound, paintSerial: owner.paintSerial,
      mapId: snap.mapId ?? null, wait: 'gameover',
      pending: snap.pendingRequest ? { ...snap.pendingRequest } : { type: 'gameover', id: owner.kind },
    }));
  } catch { /* expected: terminal receipt is best-effort evidence */ }
  if (result.completed === true) armGameOverCompletion(owner);
  laneBuildInspector(h);
}

/**
 * Step the GO owner once per due game frame; stages offscreen, commits once.
 * @param {any} h
 * @param {number} now
 * @param {boolean} [sharedFrame]
 * @returns {void}
 */
function stepGameOverOwner(h, now, sharedFrame = false) {
  const state = h.c.state;
  const owner = state.terminal.terminalGo;
  if (!owner || !owner.ready || owner.completionArmed) return;
  if (owner.failed) {
    retryGameOverOwner(h, now, owner);
    return;
  }
  if (!gameOverStepDue(h, owner, now, sharedFrame)) return;
  owner.lastTick = nextTickAnchor(owner.lastTick, now, state.options.gameTickMs);
  // MainFrame_Process precedes every native terminal Render, including
  // its no-draw loader handoff. Retrying a failed paint is not a new tick.
  advanceTerminalGameFrame(h);
  let result;
  try {
    result = owner.controller.step(`tick-${String(state.options.gameTickMs)}ms`);
  } catch (error) {
    laneNotify(h, `게임 오버 연출 오류: ${/** @type {any} */ (error).message}`);
    return;
  }
  if (!result) return;
  syncHappyEndTitleFrame(h, owner);
  // Native no-draw completion transition: arm only when a successful last
  // frame was already committed; the drain resolves after paint release.
  if (result.drew !== true || !result.display) {
    if (result.completed === true && owner.hasPainted) armGameOverCompletion(owner);
    return; // transition ticks draw nothing and mint no receipts
  }
  commitGameOverStep(h, owner, result);
}

/**
 * @param {any} h
 * @returns {{ owner: any, armed: any } | null}
 */
function gameOverCompletionArmed(h) {
  const state = h.c.state;
  const owner = state.terminal.terminalGo;
  if (!owner || !owner.completionArmed || owner.failed) return null;
  const armed = owner.completionArmed;
  if (lanePaintBusy(h)) return null; // only after the boundary released
  if (state.terminal.terminalGo !== owner || state.session.session !== armed.sessionRef) return null;
  if (!laneGateCurrent(h, armed.token) || state.session.request !== armed.token) return null;
  if (owner.occurrenceBound !== armed.occurrence) return null;
  if (!owner.hasPainted || owner.paintSerial < 1) return null;
  let live;
  try { live = state.session.session.snapshot(); } catch { /* expected: a halting VM snapshot cannot complete */ return null; }
  if (live.wait !== 'gameover' || live.pendingRequest?.type !== 'gameover' || live.pendingRequest?.id !== armed.kind) return null;
  return { owner, armed };
}

/**
 * Deferred typed GO completion: runs AFTER the paint boundary released,
 * bound to session/request/kind/occurrence plus a successful native last
 * frame. Holds the owner until commit; exactly once; uses the existing
 * typed resolver + afterCoreResume/effects. No generic queued-action
 * drain and no paintOwner bypass.
 * @param {any} h
 * @returns {boolean}
 */
function drainGameOverCompletion(h) {
  const state = h.c.state;
  const current = gameOverCompletionArmed(h);
  if (!current) return false;
  const { owner, armed } = current;
  const kind = armed.kind;
  owner.completionArmed = null; // single-shot before resolver side effects
  state.terminal.terminalInternalCompleting = true;
  try {
    h.c.api?.confirmGameOver?.(); // typed session.resolveGameOver + afterCoreResume
  } finally {
    state.terminal.terminalInternalCompleting = false;
  }
  // Resolver left the terminal wait (or nulled the session): retire owner.
  if (state.terminal.terminalGo === owner) {
    try { owner.controller.destroy(); } catch { /* expected: terminal teardown is best-effort */ }
    state.terminal.terminalGo = null;
  }
  if (kind === 3 && armed.sessionRef.gamePack?.id !== 1) {
    try { h.c.api?.backToTitle?.({ mainMenu: true }); } catch { /* expected: title boundary stays best-effort */ }
  }
  return true;
}

/**
 * Retry the SAME retained credits frame under the SAME live owner.
 * No controller.step, no receipt, no typed callback, no frame skip.
 * @param {any} h
 * @param {number} now
 * @param {any} owner
 */
function retryCreditsOwner(h, now, owner) {
  const state = h.c.state;
  if (state.terminal.terminalCredits !== owner) return true;
  if (state.session.session !== owner.sessionRef) return true;
  if (!laneGateCurrent(h, owner.token) || state.session.request !== owner.token) return true;
  if (!owner.ready || owner.completionArmed) return true;
  if (!owner.retainedPlan || !owner.retainedState) return true;
  let live;
  try { live = state.session.session.snapshot(); } catch { /* expected: a halting VM snapshot keeps the frame failed */ return true; }
  if (live.wait !== 'credits' || live.pendingRequest?.type !== 'credits') return true;
  if ((live.mapId ?? null) !== owner.mapId) return true;
  const cur = owner.controller.state;
  if (owner.retainedPlan.owner !== cur.owner || owner.retainedPlan.revision !== cur.revision) return true;
  if (now - owner.lastTick < state.options.gameTickMs) return true;
  owner.lastTick = now;
  const plan = owner.retainedPlan;
  const retained = owner.retainedState;
  const status = stageAndCommitTerminalPlan(
    h.c.renderer,
    {},
    plan,
    /** @type {(facade: any, assets: any, stagedPlan: any) => any} */ ((facade, assets, stagedPlan) => paintCreditsSurface(facade, assets, stagedPlan, lanePackId(h) === 1)),
    () => {
      if (h.c.state.terminal.terminalCredits !== owner) return false;
      if (laneSession(h) !== owner.sessionRef || !laneGateCurrent(h, owner.token) || state.session.request !== owner.token) return false;
      const latest = owner.controller.state;
      if (plan.owner !== latest.owner || plan.revision !== latest.revision) return false;
      return true;
    },
  );
  if (status === 'stale') return true;
  if (status !== 'painted') return true; // silent; first notify already emitted
  owner.paintSerial += 1;
  owner.hasPainted = true;
  try {
    const snap = state.session.session.snapshot();
    pushTerminalReceipt(h, createTerminalReceipt({
      family: 'credits', kind: null, nativeState: null,
      revision: retained.state.revision, generation: retained.state.generation,
      sessionToken: owner.sessionToken, request: owner.token,
      occurrence: owner.occurrenceBound, paintSerial: owner.paintSerial,
      mapId: snap.mapId ?? null, wait: 'credits',
      pending: snap.pendingRequest ? { ...snap.pendingRequest } : { type: 'credits', gameOverId: 2 },
    }));
  } catch { /* expected: terminal receipt is best-effort evidence */ }
  if (retained.pendingComplete === true) {
    try {
      owner.controller.confirmCreditsPainted(retained.state);
    } catch { /* expected: the credits guard rejects stale receipts */ }
  }
  owner.retainedPlan = null;
  owner.retainedState = null;
  owner.failed = false;
  laneBuildInspector(h);
  return true;
}

/**
 * Step the credits owner once per due game frame; staged commit, painted confirm.
 * @param {any} h
 * @param {number} now
 * @param {boolean} [sharedFrame]
 * @returns {void}
 */
function stepCreditsOwner(h, now, sharedFrame = false) {
  const state = h.c.state;
  const owner = state.terminal.terminalCredits;
  if (!owner || !owner.ready || owner.completionArmed) return;
  if (owner.failed) {
    retryCreditsOwner(h, now, owner);
    return;
  }
  if (owner.sessionRef !== state.session.session) return;
  if (!sharedFrame && now - owner.lastTick < state.options.gameTickMs) return;
  owner.lastTick = nextTickAnchor(owner.lastTick, now, state.options.gameTickMs);
  // Credits_Render has the same outer MainFrame_Process as GameOver.
  // A retained paint retry above is not a second Process.
  advanceTerminalGameFrame(h);
  let result;
  try {
    result = owner.controller.step(`tick-${String(state.options.gameTickMs)}ms`);
  } catch (error) {
    laneNotify(h, `엔딩 크레딧 오류: ${/** @type {any} */ (error).message}`);
    return;
  }
  if (!result || result.drew !== true) return;
  const nextState = result.next ?? owner.controller.state;
  let plan;
  try {
    const linked = state.assets.linkedText;
    plan = creditsPlan(nextState, {
      roll: getLinkedText(linked, 'credits', 0),
      end: getLinkedText(linked, 'credits', 1),
    });
  } catch (error) {
    owner.failed = true;
    owner.retainedPlan = null;
    owner.retainedState = null;
    laneNotify(h, `엔딩 크레딧 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return;
  }
  const status = stageAndCommitTerminalPlan(
    h.c.renderer,
    {},
    plan,
    /** @type {(facade: any, assets: any, stagedPlan: any) => any} */ ((facade, assets, stagedPlan) => paintCreditsSurface(facade, assets, stagedPlan, lanePackId(h) === 1)),
    () => {
      if (h.c.state.terminal.terminalCredits !== owner) return false;
      if (laneSession(h) !== owner.sessionRef || !laneGateCurrent(h, owner.token)) return false;
      const cur = owner.controller.state;
      if (plan.owner !== cur.owner || plan.revision !== cur.revision) return false;
      return true;
    },
  );
  if (status === 'stale') return;
  if (status !== 'painted') {
    owner.failed = true;
    owner.retainedPlan = plan;
    owner.retainedState = { state: nextState, pendingComplete: result.pendingComplete === true };
    laneNotify(h, '엔딩 크레딧 자료가 부족합니다: terminal paint failed');
    return;
  }
  owner.paintSerial += 1;
  owner.hasPainted = true;
  try {
    const snap = state.session.session.snapshot();
    pushTerminalReceipt(h, createTerminalReceipt({
      family: 'credits', kind: null, nativeState: null,
      revision: nextState.revision, generation: nextState.generation,
      sessionToken: owner.sessionToken, request: owner.token,
      occurrence: owner.occurrenceBound, paintSerial: owner.paintSerial,
      mapId: snap.mapId ?? null, wait: 'credits',
      pending: snap.pendingRequest ? { ...snap.pendingRequest } : { type: 'credits', gameOverId: 2 },
    }));
  } catch { /* expected: terminal receipt is best-effort evidence */ }
  if (result.pendingComplete === true) {
    // Native paints the counter10 fade BEFORE release: confirm only
    // after this successful staged commit, exactly once.
    try {
      owner.controller.confirmCreditsPainted(nextState);
    } catch { /* expected: the credits guard rejects stale receipts */ }
  }
  laneBuildInspector(h);
}

/**
 * Deferred credits completion: same busy-ownership boundary as GO. The
 * onComplete arms; this drain calls the existing menuFromGame once after
 * release with the owner still held, then retires it. Exactly once.
 * @param {any} h
 * @returns {boolean}
 */
function drainCreditsCompletion(h) {
  const state = h.c.state;
  const owner = state.terminal.terminalCredits;
  if (!owner || !owner.completionArmed || owner.failed) return false;
  const armed = owner.completionArmed;
  if (lanePaintBusy(h)) return false;
  if (state.terminal.terminalCredits !== owner || state.session.session !== armed.sessionRef) return false;
  if (!laneGateCurrent(h, armed.token) || state.session.request !== armed.token) return false;
  if (owner.occurrenceBound !== armed.occurrence) return false;
  if (!owner.hasPainted || owner.paintSerial < 1) return false;
  let live;
  try { live = state.session.session.snapshot(); } catch { /* expected: a halting VM snapshot cannot complete */ return false; }
  if (live.wait !== 'credits') return false;
  owner.completionArmed = null;
  state.terminal.terminalInternalCompleting = true;
  try {
    const done = owner;
    state.terminal.terminalCredits = null;
    try { done.controller.destroy(); } catch { /* expected: terminal teardown is best-effort */ }
    if (state.session.session.gamePack?.id === 1) {
      // StepRelease installs loader5. MenuFrame owns the next Process.
      state.session.session.resolveCredits();
      h.c.api?.afterCoreResume?.();
    } else {
      h.c.api?.menuFromGame?.();
    }
  } finally {
    state.terminal.terminalInternalCompleting = false;
  }
  return true;
}

/* ===== Ranking overlay ===== */

/**
 * Read local ranks once and expose the patched fastest/recent pair.
 * @param {any} h
 */
function createRankingRankReader(h) {
  /** @type {any} */
  let recentClearTime = null;
  const pack1 = lanePackId(h) === 1;
  const readLocalRank = () => {
    let rank = null;
    try {
      rank = loadRank(pack1 ? () => localStorage : localStorage, {
        retainNativeRank: pack1,
        reload: pack1 && h.c.state.terminal.nativeRankReadPending,
        nativeRankOwner: globalThis,
      });
    } catch (error) {
      if (!pack1) throw error;
      laneNotify(h, `순위 기록을 읽을 수 없습니다: ${/** @type {any} */ (error).message}`);
    }
    // Approved ROP1-B53 (S15-14): The APK labels the latest clear as best; the port shows the fastest valid clear and a separate recent record.
    if (pack1) {
      if (!rop1PatchEnabled(h.c, 'ROP1-B53')) {
        return rank?.isRankFileExist && rank?.records?.[0] !== -1 ? rank.records[0] : null;
      }
      const records = rank?.isRankFileExist ? rank.records ?? [] : [];
      const valid = records.filter(/** @type {(value: any) => boolean} */ ((value) => Number.isSafeInteger(value) && value >= 0));
      recentClearTime = Number.isSafeInteger(records[0]) && records[0] >= 0 ? records[0] : null;
      const best = valid.length ? Math.min(...valid) : null;
      if (recentClearTime !== best) {
        rop1FirePatch(h.c, 'ROP1-B53', 'terminal.openRankingOverlay.bestClear', {
          latest: recentClearTime,
          best,
        });
      }
      return best;
    }
    return rank?.isRankFileExist && rank?.records?.[1] !== -1 ? rank.records[1] : null;
  };
  return {
    readLocalRank,
    readRecentClearTime: () => recentClearTime,
    firstRead: pack1 && h.c.state.terminal.nativeRankReadPending === true,
  };
}

/** @param {any} h */
function createRankingController(h) {
  const reader = createRankingRankReader(h);
  const pack1 = lanePackId(h) === 1;
  const firstLocalRead = reader.firstRead;
  const connectClock = pack1 && rop1PatchEnabled(h.c, 'ROP1-B118');
  if (connectClock) {
    rop1FirePatch(h.c, 'ROP1-B118', 'terminal.createRankingController.connectClock', { packId: lanePackId(h) });
  }
  return createNativeNetworkMenu({
    packId: lanePackId(h),
    deferTouch: pack1,
    clearTime: firstLocalRead ? null : reader.readLocalRank(),
    ...(pack1 && rop1PatchEnabled(h.c, 'ROP1-B53') ? { readRecentClearTime: reader.readRecentClearTime } : {}),
    // Approved ROP1-B118 (S23-01, round 10): the APK drops MC_netConnect's -1 in _midas_funcLibConnectTimerCB and leaves _iNetConTime=-1 so page 3 waits forever; the port routes that failed connect through Network_Error to retry page 2.
    ...(connectClock ? { now: () => laneNow(h) } : {}),
    readLocalRank: firstLocalRead ? () => {
      const clearTime = reader.readLocalRank();
      h.c.state.terminal.nativeRankReadPending = false;
      return clearTime;
    } : null,
    policy: rop1PolicyOf(h.c),
  });
}

/**
 * @param {any} h
 * @param {any} overlay
 * @param {any} intent
 */
function rankingReturnMain(h, overlay, intent) {
  if (intent.selection !== 3 || intent.restoreBgm !== 8) return;
  const state = h.c.state;
  state.terminal.rankingOverlay = null;
  try { overlay.mount.unmount(); } catch { /* expected: overlay teardown is best-effort */ }
  try { overlay.layer.hidden = true; } catch { /* expected: overlay teardown is best-effort */ }
  h.c.api?.ensureTrack?.('bgm:8', overlay.token, { nativeClipLoad: true, nativeGuestInput: true });
  laneClearPanelSig(h);
  laneSyncChrome(h);
  h.c.api?.requestTitlePaint?.(overlay.token);
  try {
    const target = overlay.layer.querySelector('button[data-control]');
    void target;
  } catch { /* expected: focus repair is best-effort */ }
  h.c.api?.focusTitleSelection?.();
}

/**
 * @param {any} h
 * @param {any} overlay
 * @param {any} intent
 */
function handleRankingIntent(h, overlay, intent) {
  if (!intent) return;
  if (intent.type === 'offline-result') {
    // Truthful local result only: no request, no charge, no writes.
    // No canvas text and no toast (the original t/_T_N bank has no
    // such string; NetMenu_Render 0x587e8): the offline explanation
    // lives in the mount's accessible label.
    laneClearPanelSig(h);
    laneSyncChrome(h);
    if (lanePackId(h) !== 1) paintRankingOverlay(h, overlay.token);
    return;
  }
  if (intent.type === 'return-main') rankingReturnMain(h, overlay, intent);
}

/** @param {any} h @param {any} layer @param {any} controller */
function mountRankingOverlay(h, layer, controller) {
  const pack1 = lanePackId(h) === 1;
  return mountNativeNetworkMenu(docOf(h.c), layer, controller, {
    policy: rop1PolicyOf(h.c),
    pointForEvent: pack1 ? /** @type {(event: any) => any} */ ((event) => h.c.api?.eventLogicalPoint?.(event)) : undefined,
    onNativePointerPress: pack1 ? () => h.c.api?.unlockAudio?.() : null,
    onIntent: /** @type {(intent: any) => void} */ ((intent) => {
      const overlay = h.c.state.terminal.rankingOverlay;
      if (!overlay || overlay.controller !== controller) return;
      if (!laneGateCurrent(h, overlay.token)) return;
      handleRankingIntent(h, overlay, intent);
    }),
    onChange: () => {
      const overlay = h.c.state.terminal.rankingOverlay;
      if (!overlay || overlay.controller !== controller) return;
      laneClearPanelSig(h);
      laneSyncChrome(h);
      if (lanePackId(h) !== 1) paintRankingOverlay(h, overlay.token);
    },
    isSuspended: () => {
      const overlay = h.c.state.terminal.rankingOverlay;
      return !overlay || overlay.controller !== controller;
    },
  });
}

/**
 * Open the disconnected ranking overlay (title row3, local only).
 * @param {any} h
 * @returns {boolean}
 */
function openRankingOverlay(h) {
  const state = h.c.state;
  if (state.screen.screen !== 'title' || !state.title.titleMenu) return false;
  if (state.terminal.rankingOverlay) return true;
  closeExitOverlay(h, 'ranking-takes-over');
  const token = state.session.request;
  let controller;
  try {
    controller = createRankingController(h);
  } catch (error) {
    laneNotify(h, `순위 화면을 열 수 없습니다: ${/** @type {any} */ (error).message}`);
    return false;
  }
  const layer = ensureRankingLayer(h.c, h.c.dom?.frameWrap ?? null);
  if (!layer) return false;
  // Entry intent: stop BGM once through the existing owner.
  try {
    const audioOwner = laneAudioOwner(h);
    audioOwner?.stopBgm?.();
    state.audio.playingBgmKey = 'stop';
    state.audio.bgmPlayOk = true;
  } catch { /* expected: audio teardown is best-effort during entry */ }
  let mount;
  try {
    mount = mountRankingOverlay(h, layer, controller);
  } catch (error) {
    laneNotify(h, `순위 화면을 열 수 없습니다: ${/** @type {any} */ (error).message}`);
    return false;
  }
  layer.hidden = false;
  state.terminal.rankingOverlay = { controller, mount, layer, token, painted: false };
  laneClearPanelSig(h);
  laneSyncChrome(h);
  // NetMenu_OnMsgOpen 0x586f8 installs the owner without a Render.
  if (lanePackId(h) !== 1) paintRankingOverlay(h, token);
  // Keyboard focus must enter the actual ranking controls.
  try {
    const first = layer.querySelector('button[data-control]');
    if (first && typeof first.focus === 'function') first.focus();
  } catch { /* expected: focus repair is best-effort */ }
  return true;
}

/**
 * Repaint the retained main frame at full alpha before the ranking notebook
 * (ROP1-B289, the same correction as ROP1-B134).
 * @param {any} h
 * @param {any} overlay
 * @param {() => boolean} ownerCurrent
 * @returns {Promise<'ok' | 'stale' | 'failed'>}
 */
async function repaintRankingBackdrop(h, overlay, ownerCurrent) {
  if (lanePackId(h) !== 1) return 'ok';
  if (!rop1PatchEnabled(h.c, 'ROP1-B289')) return 'ok';
  const titleMenu = h.c.state.title.titleMenu;
  if (!titleMenu || !titleMenu.state || (titleMenu.state.view !== 'main' && titleMenu.state.view !== 'new')) return 'ok';
  const retained = titleMenu.lastPaintedPlan;
  if (!(retained && retained.ops && retained.ops[1] && retained.ops[1].alpha !== 1)) return 'ok';
  // Approved ROP1-B289 (S08-03): NetMenu_Render 0x587e8 freezes the
  // MenuFrame_drawBack dim on pages <=8; the port repaints the retained main
  // frame at full alpha (1) like ROP1-B134 before the ranking notebook,
  // decided from the retained plan's own backdrop alpha — never the stored
  // counter, which MenuFrame_Render 0x52170 already advanced past the dim
  // draw at 11/13.
  // paintPending stays ahead of the await so a second paint cannot enter
  // while this repaint is in flight.
  overlay.paintPending = true;
  try {
    const titleAssets = await h.c.api?.resolveTitleArt?.();
    if (!ownerCurrent()) return 'stale';
    const correctedOps = retained.ops.map(/** @type {(op: any, idx: number) => any} */ ((op, idx) => (idx === 1 ? { ...op, alpha: 1 } : op)));
    paintTitleMenuSurface(h.c.renderer, titleAssets, { ...retained, ops: correctedOps }, { nativeAlpha: true });
    rop1FirePatch(h.c, 'ROP1-B289', 'terminal.paintRankingOverlay.backdropAlpha', {
      fromAlpha: retained.ops[1].alpha,
      toAlpha: 1,
    }, true);
    if (rop1PatchEnabled(h.c, 'ROP1-B134')) {
      rop1FirePatch(h.c, 'ROP1-B134', 'terminal.paintRankingOverlay.confirmationBackdrop', {
        fromAlpha: retained.ops[1].alpha,
        toAlpha: 1,
      }, true);
    }
    return 'ok';
  } catch (error) {
    laneNotify(h, `순위 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return 'failed';
  } finally {
    overlay.paintPending = false;
  }
}

/**
 * Resolve the exact ranking art banks.
 * @param {any} h
 * @returns {Promise<any>}
 */
async function rankingArt(h) {
  const renderer = h.c.renderer;
  const sprites = h.c.state.assets.sprites;
  /** @type {(name: string) => Promise<any>} */
  const loadGroup = async (name) => {
    const items = laneChildItems(h, name);
    const out = await h.c.api?.loadMenuImagesBounded?.(items ?? [], /** @type {(item: any) => any} */ ((item) => renderer.loadImage(item.url, item.format)));
    for (const img of out ?? []) {
      if (!img) throw new Error(`native ranking art unavailable: ${name}`);
    }
    return out ?? [];
  };
  const [rcnoImages, rmmt, rmgm] = await Promise.all([
    (async () => {
      // Provenance: s/RCNO holds the sprite PARTS; its images resolve
      // against s/RMNO (19 children; s/RCNO itself carries 0 imageIds).
      // Matches the accepted component probe AND the notebook host.
      const entry = sprites?.get('s/RCNO');
      if (!entry || !entry.parsed) throw new Error('native ranking art unavailable: s/RCNO');
      const items = laneChildItems(h, 's/RMNO');
      const out = await h.c.api?.loadMenuImagesBounded?.(items ?? [], /** @type {(item: any) => any} */ ((item) => renderer.loadImage(item.url, item.format)));
      for (const img of out ?? []) {
        if (!img) throw new Error('native ranking art unavailable: s/RMNO');
      }
      return out ?? [];
    })(),
    loadGroup('p/RMMT'),
    loadGroup('p/RMGM'),
  ]);
  return { rcnoImages, rcno: rcnoImages, rmmt, rmgm };
}

/**
 * Retire the ranking owner after its own committed return-main intent.
 * @param {any} h
 * @param {any} overlay
 * @param {number} token
 * @param {boolean} musicServiced
 */
function rankingPaintReturnMain(h, overlay, token, musicServiced) {
  h.c.state.terminal.rankingOverlay = null;
  try { overlay.mount.unmount(); } catch { /* expected: overlay teardown is best-effort */ }
  try { overlay.layer.hidden = true; } catch { /* expected: overlay teardown is best-effort */ }
  if (!musicServiced) h.c.api?.ensureTrack?.('bgm:8', token);
  laneClearPanelSig(h);
  laneSyncChrome(h);
  h.c.api?.requestTitlePaint?.(token);
  h.c.api?.focusTitleSelection?.();
}

/**
 * Validate the overlay and build the network plan for one paint pass.
 * @param {any} h
 * @param {number} token
 * @returns {{ status?: string, overlay?: any, controller?: any, plan?: any, ownerCurrent?: () => boolean }}
 */
function beginRankingPaint(h, token) {
  const state = h.c.state;
  const overlay = state.terminal.rankingOverlay;
  if (!overlay || !laneGateCurrent(h, token) || state.screen.screen !== 'title') return { status: 'stale' };
  const pack1 = lanePackId(h) === 1;
  if (pack1 && overlay.paintPending) return { status: 'pending' };
  const controller = overlay.controller;
  let plan;
  try {
    plan = networkMenuPlan(controller.paintState ?? controller.state, { rcno: state.assets.sprites?.get('s/RCNO') ?? null }, {
      networkText: getNetworkText,
      rtcm: getRtcm,
      offlineExplanation: controller.offlineExplanation,
      gamePackId: lanePackId(h),
    });
  } catch (error) {
    laneNotify(h, `순위 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return { status: 'failed' };
  }
  if (!h.c.renderer?.font || typeof h.c.renderer.font.drawGlyph !== 'function') {
    laneNotify(h, '순위 화면 자료가 부족합니다: recovered bitmap font required');
    return { status: 'failed' };
  }
  const ownerCurrent = () => state.terminal.rankingOverlay === overlay && laneGateCurrent(h, token) && state.screen.screen === 'title';
  return { overlay, controller, plan, ownerCurrent };
}

/**
 * Commit one successfully painted network frame and its receipt.
 * @param {any} h
 * @param {any} overlay
 * @param {any} controller
 * @param {any} plan
 * @param {number} token
 * @param {boolean} musicServiced
 * @returns {'stale' | 'painted'}
 */
function finishRankingPaint(h, overlay, controller, plan, token, musicServiced) {
  const state = h.c.state;
  const pack1 = lanePackId(h) === 1;
  if (state.terminal.rankingOverlay === null || state.terminal.rankingOverlay.controller !== controller) return 'stale';
  if (!laneGateCurrent(h, token) || state.screen.screen !== 'title') return 'stale';
  if (!controller.isCurrentPlan(plan)) return 'stale';
  if (musicServiced) {
    // NetMenu_KeyPressed 0x594c8 -> MenuFrame_SetElementFunc 0x51f24..30
    // loads/plays clip8 before the old ranking picture is flushed, including
    // after Hide/Show: this new clip replaces the deferred resume intent.
    h.c.api?.ensureTrack?.('bgm:8', token, { nativeTitleReturn: true, nativeClipLoad: true });
  }
  // timerCB 0x56898..0x568c4 flushes the completed NetMenu_Render frame.
  if (pack1) h.c.renderer?.present?.();
  const beforePoint = controller.state;
  controller.commitPaint(plan);
  const paintIntent = controller.consumePaintIntent?.();
  if (pack1 && controller.state !== beforePoint && plan.netState !== 5) overlay.mount.refresh();
  if (plan.netState === 5 && controller.state.netState === 0) {
    overlay.needsSummaryPaint = true;
    overlay.mount.refresh();
  } else if (plan.netState === 0) {
    overlay.needsSummaryPaint = false;
  }
  overlay.painted = !(pack1 && plan.netState === 3 && controller.state.netState === 2);
  overlay.paintSerial = (overlay.paintSerial ?? 0) + 1;
  try {
    pushTerminalReceipt(h, createTerminalReceipt({
      family: 'network', kind: null, nativeState: null,
      revision: plan.revision, generation: plan.generation,
      sessionToken: token, request: token, occurrence: 0,
      paintSerial: overlay.paintSerial,
      mapId: null, wait: null,
      pending: { type: 'network', netState: plan.netState, sel: plan.sel },
    }));
  } catch { /* expected: terminal receipt is best-effort evidence */ }
  if (paintIntent?.type === 'return-main') rankingPaintReturnMain(h, overlay, token, musicServiced);
  return 'painted';
}

/**
 * @param {any} h
 * @param {number} token
 * @returns {Promise<'stale' | 'pending' | 'failed' | 'painted'>}
 */
async function paintRankingOverlay(h, token) {
  const setup = beginRankingPaint(h, token);
  if (setup.status !== undefined) return /** @type {any} */ (setup.status);
  const { overlay, controller, plan, ownerCurrent } = setup;
  const pack1 = lanePackId(h) === 1;
  const backdrop = await repaintRankingBackdrop(h, overlay, /** @type {any} */ (ownerCurrent));
  if (backdrop !== 'ok') return backdrop;
  /** @type {any} */
  let status = 'stale';
  try {
    if (pack1) overlay.paintPending = true;
    status = await prepareAndPaintNetworkSurface(h, overlay, plan, /** @type {any} */ (ownerCurrent));
  } catch (error) {
    if (pack1 && !/** @type {any} */ (ownerCurrent)()) return 'stale';
    laneNotify(h, `순위 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return 'failed';
  } finally {
    if (pack1) overlay.paintPending = false;
  }
  if (status !== 'painted') return status;
  const musicServiced = pack1 && controller.returnMainPending === true;
  return finishRankingPaint(h, overlay, controller, plan, token, musicServiced);
}

/**
 * Route one title-overlay key to the live ranking controller (once).
 * @param {any} h
 * @param {any} event
 * @returns {void}
 */
function routeRankingKey(h, event) {
  const state = h.c.state;
  const overlay = state.terminal.rankingOverlay;
  if (!overlay) return;
  if (!laneGateCurrent(h, overlay.token) || state.screen.screen !== 'title') return;
  let action = null;
  try {
    action = rankingKeyForEvent(event, lanePackId(h) === 1);
  } catch {
    /* expected: unrecognized key events are ignored */
    action = null;
  }
  if (action === null && lanePackId(h) === 1
    && (event?.code === 'Enter' || event?.code === 'NumpadEnter' || event?.code === 'Space')) {
    action = 'ok';
  }
  if (action === null) return;
  // Single Enter/Space activation: native button activation already
  // returned above, so this path is the body/canvas owner only.
  let result = null;
  try {
    if (action === 'left' || action === 'right' || action === 'ok' || action === 'back') {
      result = overlay.controller.pressKey(action);
    } else {
      return;
    }
  } catch {
    /* expected: the ranking controller rejects detached key events */
    return;
  }
  if (!result) return;
  if (state.terminal.rankingOverlay !== overlay) return; // stale detached event: no reopen/return
  if (result.intent) handleRankingIntent(h, overlay, result.intent);
  if (result.changed) {
    try { overlay.mount.refresh(); } catch { /* expected: mount refresh is best-effort */ }
    laneClearPanelSig(h);
    laneSyncChrome(h);
    if (lanePackId(h) !== 1) paintRankingOverlay(h, overlay.token);
  }
}

/* ===== Exit overlay ===== */

/**
 * @param {any} h
 * @param {boolean} pack1
 */
function prepareExitAudio(h, pack1) {
  if (!pack1) return;
  // MC_knlExit0x51f80..0x51f88 finishes the Android task and releases
  // music and SoundPool (DEX AudioBridge.destroy0x3c240 units0xd..0x26).
  // The adapter also cancels effects still waiting for their sample load.
  try {
    const audioOwner = laneAudioOwner(h);
    audioOwner?.resetSession?.();
    audioOwner?.stopBgm?.();
    h.c.state.audio.playingBgmKey = 'stop';
    h.c.state.audio.bgmPlayOk = true;
  } catch { /* expected: audio teardown is best-effort during exit */ }
  try { h.c.state.title.titleMenu?.invalidate?.(); } catch { /* expected: title invalidation is best-effort */ }
}

/**
 * @param {any} h
 * @param {boolean} pack1
 * @returns {boolean}
 */
function tryBrowserExit(h, pack1) {
  // P1-G05: persist the last-game choice before the location.assign check
  // so fallback/headless environments still record it cleanly.
  try {
    if (pack1 && !laneInspect(h) && typeof localStorage !== 'undefined' && localStorage) {
      writeLastGame(localStorage, lanePackId(h));
    }
  } catch { /* expected: storage access must not block the exit */ }
  if (typeof location === 'undefined' || !location || typeof location.assign !== 'function') return false;
  try {
    const target = typeof location.pathname === 'string' && location.pathname.length > 0
      ? location.pathname
      : '?select=1';
    location.assign(target);
    return true;
  } catch { /* expected: restricted location falls through to the local exit adapter */ }
  return false;
}

/**
 * @param {any} h
 * @param {any} layer
 * @param {number} token
 */
function createExitReturn(h, layer, token) {
  const returnFromExit = () => {
    const state = h.c.state;
    const overlay = state.terminal.exitOverlay;
    if (overlay === null) return false;
    if (!laneGateCurrent(h, overlay.token)) return false;
    const done = overlay;
    state.terminal.exitOverlay = null;
    try { done.mount.unmount(); } catch { /* expected: overlay teardown is best-effort */ }
    try { layer.hidden = true; } catch { /* expected: overlay teardown is best-effort */ }
    if (lanePackId(h) === 1) {
      // MainFrame_ShowNotify0x4e234: Null Show, then a fresh30ms timer.
      const now = laneNow(h);
      const period = typeof TITLE_CADENCE_MS === 'number' ? TITLE_CADENCE_MS : 50;
      const frameLoop = laneFrameLoop(h);
      if (frameLoop) {
        const timer = frameLoop.nativeTimer ??= { epoch: 0, busy: false };
        timer.epoch += 1;
        timer.period = period;
        timer.deadline = now + 30;
        timer.showAdmission = true;
      }
      state.timers.lastTick = now + 30 - period;
      laneAudioOwner(h)?.deferBgmToRender?.();
    }
    laneClearPanelSig(h);
    laneSyncChrome(h);
    h.c.api?.requestTitlePaint?.(token);
    h.c.api?.focusTitleSelection?.();
    return true;
  };
  return returnFromExit;
}

/**
 * @param {any} h
 * @param {any} layer
 * @param {() => boolean} returnFromExit
 */
function mountExitOverlayControl(h, layer, returnFromExit) {
  return mountNativeExitAdapter(docOf(h.c), layer, {
    onIntent: /** @type {(intent: any) => void} */ ((intent) => {
      if (!intent || intent.type !== 'return-main') return;
      if (intent.selection !== 4 || intent.closesTab !== false) return;
      returnFromExit();
    }),
  });
}

/**
 * Open the explicit local exit adapter (title row4) or navigate back to the pack selector.
 * @param {any} h
 * @returns {boolean}
 */
function openExitOverlay(h) {
  const state = h.c.state;
  if (state.screen.screen !== 'title') return false;
  if (state.terminal.exitOverlay) return true;
  closeRankingOverlay(h, 'exit-takes-over');
  const pack1 = lanePackId(h) === 1;
  prepareExitAudio(h, pack1);
  // Keep self-contained without host-shell imports: VM sandbox tests extract openExitOverlay directly.
  if (tryBrowserExit(h, pack1)) return true;
  const token = state.session.request;
  const layer = ensureExitLayer(h.c, h.c.dom?.frameWrap ?? null);
  if (!layer) return false;
  void describeExitPanel();
  // MC_knlExit 0x651b8 ends the task; the browser adapter cannot close the
  // tab, so its 돌아가기 control returns to the title exactly as the native
  // Show notify does. The same path serves a delivered CLR (-16).
  const returnFromExit = createExitReturn(h, layer, token);
  let mount;
  try {
    mount = mountExitOverlayControl(h, layer, returnFromExit);
  } catch (error) {
    laneNotify(h, `종료 안내를 열 수 없습니다: ${/** @type {any} */ (error).message}`);
    return false;
  }
  layer.hidden = false;
  state.terminal.exitOverlay = { mount, layer, token, returnFromExit };
  laneClearPanelSig(h);
  laneSyncChrome(h);
  try {
    const button = layer.querySelector('button[data-control="exit-return"]');
    if (button && typeof button.focus === 'function') button.focus();
  } catch { /* expected: focus repair is best-effort */ }
  return true;
}

/* ===== Menu acquisition queue ===== */

/** @param {any} h */
function ensureAcquireLayer(h) {
  const state = h.c.state.acquire;
  if (state.acquireLayer) return state.acquireLayer;
  const frameWrap = h.c.dom?.frameWrap ?? h.c.state.dom?.frameWrap ?? null;
  const doc = docOf(h.c);
  if (!doc || !frameWrap) return null;
  const layer = doc.createElement('div');
  layer.id = 'acquire-layer';
  layer.hidden = true;
  frameWrap.append(layer);
  state.acquireLayer = layer;
  return layer;
}

/**
 * Current session acquisition popup model, or null (pure over inputs).
 * @param {any} h
 * @returns {any}
 */
function sessionAcquireModel(h) {
  try {
    const state = h.c.state;
    if (state.screen.screen !== 'game' || !state.session.session || state.session.halt || !state.session.lastSnap) return null;
    if (state.session.lastSnap.wait !== 'popup' || !state.session.lastSnap.popup) return null;
    return acquireModelForPopup(h, state.session.lastSnap.popup);
  } catch {
    /* expected: malformed popup payloads have no acquisition model */
    return null;
  }
}

/**
 * Pure acquisition draw plan for a live session popup object (any of
 * the three genuine types), or null. Caller-owned catalog text:
 * type 0 item name + RTGM26, type 1 CharListInfo_getProfile(row) then
 * CharInfo_getName + RTGM27 (never the row as a profile), type 2
 * KeywordData_getSubject + RTGM28. Reused by the session overlay
 * model, the scene-state suppression check and the paint preflight so
 * all three agree on what counts as native-owned.
 * @param {any} h
 * @param {any} popup
 */
function acquireModelForPopup(h, popup) {
  try {
    const catalogs = h.c.state.assets.catalogs;
    if (!popup || !catalogs) return null;
    if (popup.type === 0) {
      const itemId = popup.itemId;
      if (!Number.isInteger(itemId) || itemId < 0) return null;
      return describeAcquisitionDraw({
        type: 0,
        itemId,
        name: getItemName(catalogs, itemId),
        common: getUiText(catalogs, 26),
      });
    }
    if (popup.type === 1) {
      const row = popup.characterRow;
      if (!Number.isInteger(row) || row < 0) return null;
      const profile = getCharacterProfile(catalogs, row);
      return describeAcquisitionDraw({
        type: 1,
        characterRow: row,
        name: getProfileName(catalogs, profile),
        common: getUiText(catalogs, 27),
      });
    }
    if (popup.type === 2) {
      const id = popup.keywordId;
      if (!Number.isInteger(id) || id < 0) return null;
      return describeAcquisitionDraw({
        type: 2,
        keywordId: id,
        name: getKeywordSubject(catalogs, id),
        common: getUiText(catalogs, 28),
      });
    }
    return null;
  } catch {
    /* expected: bad catalog rows have no acquisition model */
    return null;
  }
}

/**
 * Signature key for a session acquisition plan (type + identity id).
 * @param {any} model
 * @returns {any}
 */
function acquireModelKey(model) {
  if (model.type === 1) return model.characterRow;
  if (model.type === 2) return model.keywordId;
  return model.itemId;
}

/**
 * Retire the mounted acquisition control so its callbacks go inert.
 * @param {any} h
 * @returns {void}
 */
function retireAcquireMount(h) {
  const state = h.c.state.acquire;
  if (state.acquireMount) {
    try {
      state.acquireMount.unmount();
    } catch { /* expected: acquisition teardown is best-effort */ }
    state.acquireMount = null;
  }
  state.acquireMountSig = null;
}

/**
 * Model head for the current producer: the menu-owned queue while the bag is
 * open, else the genuine session popup.
 * @param {any} h
 * @param {boolean} menuOpen
 */
function acquireHeadModel(h, menuOpen) {
  if (!menuOpen) return sessionAcquireModel(h);
  const state = h.c.state;
  const catalogs = state.assets.catalogs;
  const queue = state.acquire.menuAcquireQueue;
  if (!(queue.length > 0 && catalogs)) return null;
  return describeAcquisitionDraw({
    type: 0,
    itemId: queue[0].itemId,
    name: getItemName(catalogs, queue[0].itemId),
    common: getUiText(catalogs, 26),
  });
}

/**
 * @param {any} h
 * @param {any} captured
 * @param {{ x: number, y: number }} point
 * @param {any} event
 */
function acquirePointDown(h, captured, point, event) {
  const state = h.c.state;
  if (captured.session !== state.session.session || captured.request !== state.session.request
    || captured.sig !== state.acquire.acquireMountSig || captured.menuOpen !== laneMenuOpen(h)) return;
  if (captured.menuOpen) {
    if (captured.gen !== state.acquire.menuAcquireGen || captured.item !== state.acquire.menuAcquireQueue[0]?.itemId) return;
  } else if (captured.seq !== state.session.sessionPopupSeq) return;
  h.c.api?.routeCanvasPointer?.(point, event);
}

/** @param {any} h @param {any} captured */
function acquireAck(h, captured) {
  const state = h.c.state;
  if (captured.menuOpen) {
    ackMenuAcquire(h, captured.gen, captured.item);
    return;
  }
  if (captured.session !== state.session.session) return;
  if (captured.seq !== state.session.sessionPopupSeq) return;
  if (captured.sig !== state.acquire.acquireMountSig) return;
  h.c.api?.dismissPopupOfType?.(captured.type);
}

/**
 * @param {any} h
 * @param {any} layer
 * @param {any} model
 * @param {boolean} menuOpen
 * @param {string} sig
 */
function mountAcquireControl(h, layer, model, menuOpen, sig) {
  const state = h.c.state;
  retireAcquireMount(h);
  const captured = {
    gen: state.acquire.menuAcquireGen,
    item: menuOpen ? state.acquire.menuAcquireQueue[0].itemId : null,
    menuOpen,
    type: model.type,
    session: state.session.session,
    seq: state.session.sessionPopupSeq,
    sig,
    request: state.session.session?.gamePack?.id === 1 ? state.session.request : null,
  };
  const pack1 = captured.session?.gamePack?.id === 1;
  try {
    state.acquire.acquireMount = mountNativeAcquisitionLayer(docOf(h.c), layer, model, {
      pointForEvent: pack1 ? /** @type {(event: any) => any} */ ((event) => h.c.api?.eventLogicalPoint?.(event)) : undefined,
      // PointXY input shares the canvas owner's raw latch and Render
      // consumption; the transparent frame must not wait for release.
      onPointDown: pack1 ? /** @type {(point: any, event: any) => any} */ ((point, event) => acquirePointDown(h, captured, point, event)) : null,
      onAck: () => acquireAck(h, captured),
    });
    state.acquire.acquireMountSig = sig;
  } catch (error) {
    laneReportError(h, error);
  }
}

/**
 * Sync the positioned acquisition acknowledgment control.
 * @param {any} h
 * @returns {void}
 */
function syncAcquireLayer(h) {
  const state = h.c.state;
  const layer = ensureAcquireLayer(h);
  if (!layer) return;
  const menuOpen = laneMenuOpen(h);
  const model = acquireHeadModel(h, menuOpen);
  if (!model) {
    retireAcquireMount(h);
    try {
      if (typeof layer.replaceChildren === 'function') layer.replaceChildren();
      else while (layer.firstChild) layer.removeChild(layer.firstChild);
    } catch { /* expected: acquisition teardown is best-effort */ }
    layer.hidden = true;
    try { layer.removeAttribute('data-acquire-pending'); } catch { /* expected: detached DOM shims reject attributes */ }
    if (lanePackId(h) === 1) h.c.api?.syncFrameErrorOwnership?.();
    return;
  }
  layer.hidden = false;
  if (lanePackId(h) === 1) h.c.api?.syncFrameErrorOwnership?.();
  // Truthful queue depth for readers: menu-owned pending outputs, or
  // exactly one genuine session popup. DOM presence alone never proves
  // the canvas frame; the ack control works regardless of paint state.
  try {
    layer.setAttribute('data-acquire-pending', String(menuOpen ? state.acquire.menuAcquireQueue.length : 1));
  } catch { /* expected: detached DOM shims reject attributes */ }
  const sig = menuOpen
    ? `menu:${state.acquire.menuAcquireGen}:${state.acquire.menuAcquireQueue[0].itemId}`
    : `session:${model.type}:${acquireModelKey(model)}:${state.session.sessionPopupSeq}`;
  if (sig !== state.acquire.acquireMountSig) mountAcquireControl(h, layer, model, menuOpen, sig);
  // The current OK owns focus while the queue/popup is visible and
  // no recovery panel covers it.
  if (layer.inert) return;
  const doc = docOf(h.c);
  if (!doc) return;
  try {
    const active = doc.activeElement;
    if (!active || !layer.contains(active)) {
      const ok = layer.querySelector('button[data-menu-action="acquire-ok"]');
      if (ok && typeof ok.focus === 'function') ok.focus();
    }
  } catch { /* expected: focus repair is best-effort */ }
}

/**
 * Acknowledge one menu-owned acquisition output (no VM effects).
 * Identity-guarded: only the currently mounted head (generation +
 * item) advances the queue, so a key and its native button click, a
 * refresh, a later menu tick, or a detached old OK can never
 * acknowledge twice or reach into the next output.
 * @param {any} h
 * @param {number} [expectedGen]
 * @param {number} [expectedItem]
 */
function ackMenuAcquire(h, expectedGen = h.c.state.acquire.menuAcquireGen, expectedItem = h.c.state.acquire.menuAcquireQueue[0]?.itemId) {
  const state = h.c.state;
  const gen = expectedGen;
  const item = expectedItem;
  if (!laneMenuOpen(h) || state.acquire.menuAcquireQueue.length === 0) return;
  if (lanePackId(h) === 1 && h.c.api?.isFrameErrorVisible?.() === true) return;
  if (gen !== state.acquire.menuAcquireGen) return;
  if (state.acquire.menuAcquireQueue[0].itemId !== item) return;
  state.acquire.menuAcquireQueue = state.acquire.menuAcquireQueue.slice(1);
  state.acquire.menuAcquireGen += 1;
  retireAcquireMount(h);
  laneClearPanelSig(h);
  laneSyncChrome(h);
  h.c.api?.requestMenuPaint?.(state.session.request);
}

/* ===== Installer ===== */

/** @param {any} h */
function disposeChoiceTerminalHost(h) {
  detachChoiceOwner(h);
  destroyTerminalPresentations(h, 'dispose');
  closeRankingOverlay(h, 'dispose');
  closeExitOverlay(h, 'dispose');
  retireAcquireMount(h);
  const state = h.c.state;
  state.acquire.menuAcquireQueue = [];
  state.acquire.menuAcquireGen += 1;
  state.terminal.terminalInternalCompleting = false;
}

/** @param {any} h */
function buildChoiceLaneApi(h) {
  return {
    ensureNativeChoiceLayer: () => ensureNativeChoiceLayer(h),
    choiceResumeDue: /** @type {(tick: any, phase: any, ownerId: any, packId: any) => any} */ ((tick, phase, ownerId, packId) => choiceResumeDue(tick, phase, ownerId, packId)),
    detachChoiceOwner: () => detachChoiceOwner(h),
    choiceOwnerLive: () => choiceOwnerLive(h),
    syncChoiceOwner: () => syncChoiceOwner(h),
    syncNativeChoiceLayer: () => syncNativeChoiceLayer(h),
    choiceSelectRow: /** @type {(index: any, expectedId: any) => any} */ ((index, expectedId) => choiceSelectRow(h, index, expectedId)),
    choiceConfirmRow: /** @type {(index: any, expectedId: any) => any} */ ((index, expectedId) => choiceConfirmRow(h, index, expectedId)),
    queueNativeChoicePoint: /** @type {(x: any, y: any) => any} */ ((x, y) => queueNativeChoicePoint(h, x, y)),
    queueNativeChoiceRow: /** @type {(index: any, expectedId: any) => any} */ ((index, expectedId) => queueNativeChoiceRow(h, index, expectedId)),
    consumeNativeChoicePoint: () => consumeNativeChoicePoint(h),
    handleChoiceKey: /** @type {(action: any) => any} */ ((action) => handleChoiceKey(h, action)),
    choiceTapRow: /** @type {(ctrlSnap: any, x: any, y: any, policy: any) => any} */ ((ctrlSnap, x, y, policy) => choiceTapRow(ctrlSnap, x, y, policy)),
    resolveChoiceArt: () => resolveChoiceArt(h),
    probeChoiceDrawable: /** @type {(targetRenderer: any, assets: any) => any} */ ((targetRenderer, assets) => probeChoiceDrawable(targetRenderer, assets)),
    choiceReceiptCurrent: /** @type {(owner: any, phase: any, selection: any, token: any) => any} */ ((owner, phase, selection, token) => choiceReceiptCurrent(h, owner, phase, selection, token)),
  };
}

/** @param {any} h */
function buildTerminalLaneApi(h) {
  return {
    terminalNoteSessionRef: /** @type {(ref: any) => any} */ ((ref) => terminalNoteSessionRef(h, ref)),
    destroyTerminalGo: /** @type {(reason: any) => any} */ ((reason) => destroyTerminalGo(h, reason)),
    destroyTerminalCredits: /** @type {(reason: any) => any} */ ((reason) => destroyTerminalCredits(h, reason)),
    destroyTerminalPresentations: /** @type {(reason: any) => any} */ ((reason) => destroyTerminalPresentations(h, reason)),
    terminalOwnsCanvas: () => terminalOwnsCanvas(h),
    hasTypedTerminalPending: () => hasTypedTerminalPending(h),
    terminalBlocksSessionReplacement: () => terminalBlocksSessionReplacement(h),
    currentTerminalIdentity: () => currentTerminalIdentity(h),
    pushTerminalReceipt: /** @type {(receipt: any) => any} */ ((receipt) => pushTerminalReceipt(h, receipt)),
    closeRankingOverlay: /** @type {(reason: any) => any} */ ((reason) => closeRankingOverlay(h, reason)),
    closeExitOverlay: /** @type {(reason: any) => any} */ ((reason) => closeExitOverlay(h, reason)),
    resolveGameOverAssets: /** @type {(kind: any) => any} */ ((kind) => resolveGameOverAssets(h, kind)),
    ensureGameOverOwner: /** @type {(options: any) => any} */ ((options) => ensureGameOverOwner(h, options)),
    ensureCreditsOwner: () => ensureCreditsOwner(h),
    retryGameOverOwner: /** @type {(now: any, owner: any) => any} */ ((now, owner) => retryGameOverOwner(h, now, owner)),
    stepGameOverOwner: /** @type {(now: any, sharedFrame: any) => any} */ ((now, sharedFrame) => stepGameOverOwner(h, now, sharedFrame)),
    drainGameOverCompletion: () => drainGameOverCompletion(h),
    retryCreditsOwner: /** @type {(now: any, owner: any) => any} */ ((now, owner) => retryCreditsOwner(h, now, owner)),
    stepCreditsOwner: /** @type {(now: any, sharedFrame: any) => any} */ ((now, sharedFrame) => stepCreditsOwner(h, now, sharedFrame)),
    drainCreditsCompletion: () => drainCreditsCompletion(h),
    openRankingOverlay: () => openRankingOverlay(h),
    paintRankingOverlay: /** @type {(token: any) => any} */ ((token) => paintRankingOverlay(h, token)),
    openExitOverlay: () => openExitOverlay(h),
    routeRankingKey: /** @type {(event: any) => any} */ ((event) => routeRankingKey(h, event)),
  };
}

/** @param {any} h */
function buildAcquireLaneApi(h) {
  return {
    ensureAcquireLayer: () => ensureAcquireLayer(h),
    sessionAcquireModel: () => sessionAcquireModel(h),
    acquireModelForPopup: /** @type {(popup: any) => any} */ ((popup) => acquireModelForPopup(h, popup)),
    acquireModelKey: /** @type {(model: any) => any} */ ((model) => acquireModelKey(model)),
    retireAcquireMount: () => retireAcquireMount(h),
    syncAcquireLayer: () => syncAcquireLayer(h),
    ackMenuAcquire: /** @type {(expectedGen: any, expectedItem: any) => any} */ ((expectedGen, expectedItem) => ackMenuAcquire(h, expectedGen, expectedItem)),
  };
}

/** @param {any} h */
function buildChoiceTerminalApi(h) {
  return Object.assign(buildChoiceLaneApi(h), buildTerminalLaneApi(h), buildAcquireLaneApi(h));
}

/**
 * Install the Pack-1 choice/terminal lane on the shared host context.
 * Registers the original app.js seam names on `c.api` and one cleanup that
 * detaches every owner/layer this lane created.
 * @param {any} c
 * @returns {any}
 */
export function installRop1ChoiceTerminalLane(c) {
  if (!c || typeof c !== 'object') return null;
  const host = createChoiceTerminalHost(c);
  registerRop1LaneApi(c, buildChoiceTerminalApi(host));
  if (typeof c.addCleanup === 'function') c.addCleanup(() => disposeChoiceTerminalHost(host));
  return c.api ?? null;
}
