// @ts-check
import { getActivePatchPolicy } from '../../../../../platform/contracts/patch-policy.js';
import { networkOptionRectsForPack, NETWORK_CANCEL_RECT, DEFAULT_OFFLINE_EXPLANATION, pointInRect, isOutsideCanvas, optionIdAtPoint } from './shared.js';
import { assertKey, normalizeNetworkKey, returnMainIntent, offlineResultIntent, PAINT_STARTED_AT, PACK1_CONNECT_TIMER_MS, PACK1_TIMER_EARLY_ADMIT_MS, PACK1_CONNECT_TIMEOUT_MS, PACK1_CONNECT_RENDER_FALLBACK, connectingKeyAllowed } from './input.js';

/**
 * Create the isolated disconnected ranking controller. Options:
 * - `offlineExplanation`: truthful adapter note for state 2 (never a
 *   bank id, never claiming a request). Defaults to
 *   DEFAULT_OFFLINE_EXPLANATION.
 *
 * Pure: dispatch() never touches fetch/socket/SMS/storage/VM/audio.
 * Every result is `{ next, intent, changed }` with frozen snapshots.
 */
export function createNativeNetworkMenu(/** @type {any} */ options = {}) {
  const ctx = createNetworkMenuContext(options);
  return {
    get state() { return ctx.current; },
    get policy() { return ctx.policy; },
    get paintState() { return paintNetworkState(ctx); },
    get returnMainPending() { return networkReturnMainPending(ctx); },
    get owner() { return ctx.owner; },
    // MIDASKernelManager::timerLoop 0x69108..0x691ec walks every due timer in
    // registration order; the 100 ms connect reservation (_midas_funcLibConnect
    // 0x237c0..0x237d0) is ordered against the main reservation, not polled first.
    get connectDueAt() {
      return ctx.packId === 1 && ctx.current.netState === 3 ? ctx.connectDeadline : null;
    },
    // Registration sequence shared with the host main timer (same list).
    get timerOrder() { return ctx.timerOrder; },
    get connectOrder() {
      return ctx.packId === 1 && ctx.current.netState === 3 ? ctx.connectOrder : null;
    },
    get offlineExplanation() { return ctx.offlineExplanation; },
    pressKey: (/** @type {any} */ key) => pressNetworkKey(ctx, key),
    touch: (/** @type {any} */ x, /** @type {any} */ y) => touchNetworkMenu(ctx, x, y),
    commitPaint: (/** @type {any} */ plan) => commitNetworkPaint(ctx, plan),
    consumePaintIntent: () => consumeNetworkPaintIntent(ctx),
    isCurrentPlan: (/** @type {any} */ plan) => isCurrentNetworkPlan(ctx, plan),
    paintIdentity: () => networkPaintIdentity(ctx),
    invalidate: () => invalidateNetworkMenu(ctx),
    stepConnect: (/** @type {any} */ now) => stepNetworkConnect(ctx, now),
    hideNotify: () => hideNetworkNotify(ctx),
    entryIntent: networkEntryIntent,
  };
}

/** Mutable controller context shared by the module-level dispatch helpers. */
function createNetworkMenuContext(/** @type {any} */ options) {
  const offlineExplanation = options.offlineExplanation ?? DEFAULT_OFFLINE_EXPLANATION;
  if (typeof offlineExplanation !== 'string' || offlineExplanation.length === 0) {
    throw new TypeError('native-network-menu: offlineExplanation must be a non-empty string');
  }
  if (options.offlineExplanation !== undefined && typeof options.offlineExplanation !== 'string') {
    throw new TypeError('native-network-menu: offlineExplanation must be a non-empty string');
  }
  const packId = options.packId ?? 1;
  /** @type {any} */
  const ctx = {
    clearTime: options.clearTime ?? null,
    clock: typeof options.now === 'function' ? options.now : null,
    deferTouch: options.deferTouch === true,
    generation: 0,
    offlineExplanation,
    owner: Object.freeze({ kind: 'native-network-menu-owner', packId, inGame: options.inGame === true }),
    packId,
    policy: options.patchPolicy ?? options.policy ?? getActivePatchPolicy(),
    readLocalRank: options.readLocalRank,
    readRecentClearTime: options.readRecentClearTime,
    revision: 0,
    pendingTouch: null,
    paintIntent: null,
    progressCount: 0,
    connectingRenders: 0,
    connectStartedAt: null,
    connectDeadline: null,
    connectOrder: null,
    // MIDASKernelManager::timerLoop 0x69108..0x691ec snapshots due timers in the
    // registration list order that MC_knlSetTimer 0x62138..0x62150 appends to.
    // The host frame loop shares this counter so a main-timer rearm also lands
    // behind (_midas_funcLibConnect 0x237c0..0x237d0) when it happens later.
    timerOrder: { seq: 0, next() { this.seq += 1; return this.seq; } },
    current: null,
  };
  ctx.current = freezeNetworkInitialState(ctx);
  return ctx;
}

function freezeNetworkInitialState(/** @type {any} */ ctx) {
  return Object.freeze({
    owner: ctx.owner,
    kind: 'network-menu',
    // NetMenu_OnMsgOpen 0x5872c..0x58748 uses page 5 for the first local rf read.
    netState: ctx.packId === 1 && typeof ctx.readLocalRank === 'function' ? 5 : 0,
    sel: 0,
    clearTime: ctx.clearTime,
    // Approved ROP1-B53 (S15-14): The APK exposes only latest-as-best; the port keeps recent time separate.
    ...(ctx.packId === 1 && typeof ctx.readRecentClearTime === 'function' ? { recentClearTime: ctx.readRecentClearTime() } : {}),
    offlineExplanation: ctx.offlineExplanation,
    revision: ctx.revision,
    generation: ctx.generation,
  });
}

function bumpNetworkRevision(/** @type {any} */ ctx) {
  ctx.revision += 1;
  ctx.generation += 1;
}

function networkNoChange(/** @type {any} */ ctx) {
  return { next: ctx.current, intent: null, changed: false };
}

function sampleNetworkClock(/** @type {any} */ ctx, /** @type {any} */ explicitNow = undefined) {
  if (Number.isFinite(explicitNow)) return Math.trunc(explicitNow);
  if (ctx.clock !== null) {
    const value = ctx.clock();
    if (Number.isFinite(value)) return Math.trunc(value);
  }
  return null;
}

function clearNetworkConnect(/** @type {any} */ ctx) {
  ctx.progressCount = 0;
  ctx.connectingRenders = 0;
  ctx.connectStartedAt = null;
  ctx.connectDeadline = null;
  ctx.connectOrder = null;
}

function armNetworkConnect(/** @type {any} */ ctx, /** @type {any} */ explicitNow) {
  clearNetworkConnect(ctx);
  if (ctx.packId !== 1) return;
  // Approved ROP1-B118 (S23-01, round 10): the APK drops MC_netConnect's -1 in _midas_funcLibConnectTimerCB and leaves _iNetConTime=-1 so page 3 waits forever; the port arms the 100 ms callback and 60 s timeout from the input/Render start and routes that failed connect through Network_Error to retry page 2.
  const startedAt = sampleNetworkClock(ctx, explicitNow);
  if (startedAt !== null) {
    ctx.connectStartedAt = startedAt;
    ctx.connectDeadline = startedAt + PACK1_CONNECT_TIMER_MS;
    ctx.connectOrder = ctx.timerOrder.next();
  }
}

function recordNetworkPendingRenderStart(/** @type {any} */ ctx) {
  if (!ctx.pendingTouch) return null;
  // NetMenu_Render 0x5881c/0x589d8 -> NetMenu_checkTouchPoint 0x58360..0x58370
  // arms _midas_funcLibConnect 0x237c0 before drawing page 3.
  const startedAt = sampleNetworkClock(ctx);
  ctx.pendingTouch.renderRevision = ctx.revision;
  ctx.pendingTouch.renderStartedAt = startedAt;
  return startedAt;
}

function withNetworkPaintStart(/** @type {any} */ target, /** @type {any} */ startedAt, /** @type {any} */ freeze = true) {
  if (startedAt !== null) {
    Object.defineProperty(target, PAINT_STARTED_AT, { value: startedAt });
  }
  return freeze ? Object.freeze(target) : target;
}

function snapshotNetworkState(/** @type {any} */ ctx, /** @type {any} */ draft) {
  const next = Object.freeze({
    owner: ctx.owner,
    kind: 'network-menu',
    netState: draft.netState,
    ...(ctx.packId === 1 && draft.netState === 3 ? { progressCount: ctx.progressCount } : {}),
    sel: draft.sel,
    clearTime: draft.clearTime ?? ctx.clearTime,
    ...(ctx.packId === 1 && typeof ctx.readRecentClearTime === 'function' ? { recentClearTime: ctx.readRecentClearTime() } : {}),
    offlineExplanation: draft.offlineExplanation,
    revision: draft.revision,
    generation: draft.generation,
  });
  ctx.current = next;
  return next;
}

function editNetworkState(/** @type {any} */ ctx, /** @type {any} */ mutate) {
  const draft = {
    netState: ctx.current.netState,
    sel: ctx.current.sel,
    clearTime: ctx.current.clearTime,
    offlineExplanation: ctx.current.offlineExplanation,
    revision: ctx.revision,
    generation: ctx.generation,
  };
  mutate(draft);
  draft.revision = ctx.revision;
  draft.generation = ctx.generation;
  return snapshotNetworkState(ctx, draft);
}

/** Host entry intent: stop BGM on open (NetMenu_OnMsgOpen frees BGM). */
function networkEntryIntent() {
  return Object.freeze({ type: 'entry-stop-bgm' });
}

function failNetworkConnect(/** @type {any} */ ctx) {
  clearNetworkConnect(ctx);
  bumpNetworkRevision(ctx);
  return { next: editNetworkState(ctx, (/** @type {any} */ draft) => { draft.netState = 2; draft.sel = 0; }), intent: null, changed: true };
}

function pressNetworkOk(/** @type {any} */ ctx, /** @type {any} */ startedAt = undefined) {
  if (ctx.current.netState === 0) {
    bumpNetworkRevision(ctx);
    return { next: editNetworkState(ctx, (/** @type {any} */ draft) => { draft.netState = 1; draft.sel = 0; }), intent: null, changed: true };
  }
  if (ctx.current.netState === 1 || ctx.current.netState === 2) {
    return pressNetworkConfirmOption(ctx, startedAt);
  }
  return networkNoChange(ctx);
}

function pressNetworkConfirmOption(/** @type {any} */ ctx, /** @type {any} */ startedAt) {
  if (ctx.current.sel !== 0) {
    return { next: ctx.current, intent: returnMainIntent('select-no'), changed: false };
  }
  const from = ctx.current.netState;
  // NetMenu_ChangeNetState 0x58280 resets _iNetCount; _midas_funcLibConnect 0x237c0 arms the 100 ms timer.
  // Approved ROP1-B118 (S23-01, round 10): the APK drops MC_netConnect's -1 in _midas_funcLibConnectTimerCB and leaves _iNetConTime=-1 so page 3 waits forever; the port routes that failed connect through Network_Error to retry page 2.
  armNetworkConnect(ctx, startedAt);
  bumpNetworkRevision(ctx);
  const next = editNetworkState(ctx, (/** @type {any} */ draft) => { draft.netState = ctx.packId === 1 ? 3 : 2; draft.sel = 0; });
  return { next, intent: ctx.packId === 1 ? null : offlineResultIntent(from), changed: true };
}

function pressNetworkBack(/** @type {any} */ ctx) {
  return { next: ctx.current, intent: returnMainIntent('cancel'), changed: false };
}

function moveNetworkSelection(/** @type {any} */ ctx, /** @type {any} */ delta) {
  if (ctx.current.netState !== 1 && ctx.current.netState !== 2) return networkNoChange(ctx);
  const sel = (ctx.current.sel + delta + 2) % 2;
  if (sel === ctx.current.sel) return networkNoChange(ctx);
  bumpNetworkRevision(ctx);
  return { next: editNetworkState(ctx, (/** @type {any} */ draft) => { draft.sel = sel; }), intent: null, changed: true };
}

function pressNetworkKey(/** @type {any} */ ctx, /** @type {any} */ key) {
  const action = normalizeNetworkKey(key);
  if (action === null) return networkNoChange(ctx);
  assertKey(action);
  if (ctx.current.netState === 5) return networkNoChange(ctx);
  // Approved ROP1-B09: connecting keeps native key lock except Back, which uses ordinary ranking return.
  if (ctx.packId === 1 && ctx.current.netState === 3 && !connectingKeyAllowed(action, ctx.policy)) {
    return networkNoChange(ctx);
  }
  if (action === 'ok') return pressNetworkOk(ctx);
  if (action === 'back') return pressNetworkBack(ctx);
  if (action === 'left') return moveNetworkSelection(ctx, -1);
  return moveNetworkSelection(ctx, 1);
}

function assertNetworkTouch(/** @type {any} */ x, /** @type {any} */ y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new TypeError('native-network-menu: touch coordinates must be finite');
  }
}

function applyNetworkTouch(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ startedAt = undefined) {
  assertNetworkTouch(x, y);
  if (isOutsideCanvas(x, y)) return networkNoChange(ctx);
  if (ctx.current.netState === 5) return networkNoChange(ctx);
  if (ctx.current.netState === 0 && ctx.owner.packId === 1) return pressNetworkOk(ctx, startedAt);
  // Approved ROP1-B136 (S08-01): NetMenu_checkTouchPoint 0x58320/0x58338 is inclusive in the APK; Pack 1 uses strict upper bounds on cancel and Yes/No zones.
  if (pointInRect(x, y, NETWORK_CANCEL_RECT, ctx.owner.packId)) return pressNetworkBack(ctx);
  if (ctx.packId === 1 && ctx.current.netState === 3) return networkNoChange(ctx);
  if (ctx.current.netState === 0) return pressNetworkOk(ctx, startedAt);
  const id = optionIdAtPoint(x, y, networkOptionRectsForPack(ctx.current.netState, ctx.owner.packId, ctx.owner.inGame), ctx.owner.packId);
  if (id === null) return networkNoChange(ctx);
  if (id !== ctx.current.sel) {
    bumpNetworkRevision(ctx);
    return { next: editNetworkState(ctx, (/** @type {any} */ draft) => { draft.sel = id; }), intent: null, changed: true };
  }
  return pressNetworkOk(ctx, startedAt);
}

function touchNetworkMenu(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
  assertNetworkTouch(x, y);
  if (isOutsideCanvas(x, y)) return networkNoChange(ctx);
  if (ctx.packId !== 1 || ctx.deferTouch !== true) return applyNetworkTouch(ctx, x, y);
  // MainFrame_setTouchPoint 0x4df20..0x4df34 retains a stored point only while X>0.
  // Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
  if (ctx.pendingTouch?.x >= 0) return networkNoChange(ctx);
  ctx.pendingTouch = { x, y, touchedAt: sampleNetworkClock(ctx), renderStartedAt: null, renderRevision: null };
  // Page5 is outside NetMenu_checkTouchPoint's input masks: consuming its
  // point cannot change the loading plan or invalidate that pending paint.
  if (ctx.current.netState === 5) return networkNoChange(ctx);
  bumpNetworkRevision(ctx);
  return { next: editNetworkState(ctx, () => {}), intent: null, changed: false };
}

function resolveNetworkPaintStart(/** @type {any} */ ctx, /** @type {any} */ plan, /** @type {any} */ point) {
  if (Number.isFinite(plan[PAINT_STARTED_AT])) return Math.trunc(plan[PAINT_STARTED_AT]);
  if (point.renderRevision === ctx.revision && point.renderStartedAt !== null) return point.renderStartedAt;
  return point.touchedAt;
}

function advanceNetworkConnect(/** @type {any} */ ctx) {
  // NetMenu_Render 0x58c18..0x58c38: +2 per Render, wrap strictly above 100.
  ctx.progressCount = ctx.progressCount + 2 > 100 ? 0 : ctx.progressCount + 2;
  ctx.connectingRenders += 1;
  // Approved ROP1-B118 (S23-01, round 10): the APK drops MC_netConnect's -1 in _midas_funcLibConnectTimerCB and leaves _iNetConTime=-1 so page 3 waits forever; the port routes that failed connect through Network_Error to retry page 2.
  const t = sampleNetworkClock(ctx);
  if (t !== null
    ? (ctx.connectStartedAt !== null && t - ctx.connectStartedAt > PACK1_CONNECT_TIMEOUT_MS)
    : ctx.connectingRenders >= PACK1_CONNECT_RENDER_FALLBACK) {
    return failNetworkConnect(ctx).next;
  }
  bumpNetworkRevision(ctx);
  return editNetworkState(ctx, () => {});
}

function commitNetworkPaint(/** @type {any} */ ctx, /** @type {any} */ plan) {
  if (!plan || plan.owner !== ctx.owner || plan.revision !== ctx.revision) return ctx.current;
  if (ctx.pendingTouch) {
    const point = ctx.pendingTouch;
    const startedAt = resolveNetworkPaintStart(ctx, plan, point);
    ctx.pendingTouch = null;
    ctx.paintIntent = applyNetworkTouch(ctx, point.x, point.y, startedAt).intent;
    if (ctx.paintIntent?.type === 'return-main') return ctx.current;
  }
  if (ctx.current.netState === 5) {
    // NetMenu_Render 0x5935c changes page during the loading Render;
    // keep its loading plan visible until the next accepted paint.
    const localClearTime = ctx.readLocalRank();
    bumpNetworkRevision(ctx);
    return editNetworkState(ctx, (/** @type {any} */ draft) => { draft.netState = 0; draft.clearTime = localClearTime; });
  }
  if (ctx.packId === 1 && ctx.current.netState === 3) return advanceNetworkConnect(ctx);
  return ctx.current;
}

function isCurrentNetworkPlan(/** @type {any} */ ctx, /** @type {any} */ plan) {
  return Boolean(plan) && plan.owner === ctx.owner && plan.revision === ctx.revision;
}

function networkPaintIdentity(/** @type {any} */ ctx) {
  return withNetworkPaintStart({ owner: ctx.owner, revision: ctx.revision }, recordNetworkPendingRenderStart(ctx), false);
}

function invalidateNetworkMenu(/** @type {any} */ ctx) {
  bumpNetworkRevision(ctx);
  return editNetworkState(ctx, () => {});
}

function stepNetworkConnect(/** @type {any} */ ctx, /** @type {any} */ now) {
  if (ctx.packId !== 1 || ctx.current.netState !== 3) return networkNoChange(ctx);
  const t = sampleNetworkClock(ctx, now);
  if (t === null) return networkNoChange(ctx);
  // Approved ROP1-B118 (S23-01, round 10): the APK drops MC_netConnect's -1 in _midas_funcLibConnectTimerCB and leaves _iNetConTime=-1 so page 3 waits forever; the port routes that failed connect through Network_Error to retry page 2.
  if ((ctx.connectDeadline !== null && t + PACK1_TIMER_EARLY_ADMIT_MS > ctx.connectDeadline)
    || (ctx.connectStartedAt !== null && t - ctx.connectStartedAt > PACK1_CONNECT_TIMEOUT_MS)) {
    return failNetworkConnect(ctx);
  }
  return networkNoChange(ctx);
}

function hideNetworkNotify(/** @type {any} */ ctx) {
  if (ctx.packId !== 1 || ctx.current.netState !== 3) return networkNoChange(ctx);
  // NetMenu_HideNotify 0x587d0..0x587dc -> Network_Error 0x57698:
  // close rank-use, then ChangeNetState(2) 0x58254 clears count/sel.
  // Keep the retained point for the first retry Render after Show.
  return failNetworkConnect(ctx);
}

function consumeNetworkPaintIntent(/** @type {any} */ ctx) {
  const intent = ctx.paintIntent;
  ctx.paintIntent = null;
  return intent;
}

function paintNetworkState(/** @type {any} */ ctx) {
  if (!ctx.pendingTouch) return ctx.current;
  // NetMenu_Render 0x5881c/0x589d8 consumes input before choosing its page.
  const startedAt = recordNetworkPendingRenderStart(ctx);
  const { x, y } = ctx.pendingTouch;
  if (ctx.current.netState === 0) return withNetworkPaintStart({ ...ctx.current, netState: 1, sel: 0 }, startedAt);
  // Approved ROP1-B136 (S08-01): strict upper bounds on deferred Pack-1 cancel and Yes/No preview.
  if ((ctx.current.netState !== 1 && ctx.current.netState !== 2) || pointInRect(x, y, NETWORK_CANCEL_RECT, ctx.packId)) return ctx.current;
  const id = optionIdAtPoint(x, y, networkOptionRectsForPack(ctx.current.netState, ctx.packId, ctx.owner.inGame), ctx.packId);
  if (id === null) return ctx.current;
  if (id !== ctx.current.sel) return withNetworkPaintStart({ ...ctx.current, sel: id }, startedAt);
  return id === 0 ? withNetworkPaintStart({ ...ctx.current, netState: ctx.packId === 1 ? 3 : 2, sel: 0,
    ...(ctx.packId === 1 ? { progressCount: 0 } : {}) }, startedAt) : ctx.current;
}

function networkReturnMainPending(/** @type {any} */ ctx) {
  // NetMenu_checkTouchPoint 0x58320/0x58360 dispatches cancel or
  // the already-selected NO before the retiring NetMenu_Render finishes.
  // Inspect the point without publishing/consuming its post-flush intent.
  if (!ctx.pendingTouch || ctx.packId !== 1 || ![1, 2, 3].includes(ctx.current.netState)) return false;
  const { x, y } = ctx.pendingTouch;
  // Approved ROP1-B136 (S08-01): strict upper bounds on deferred Pack-1 cancel and Yes/No return inspection.
  return pointInRect(x, y, NETWORK_CANCEL_RECT, ctx.packId)
    || (ctx.current.netState !== 3 && ctx.current.sel === 1 && optionIdAtPoint(x, y,
      networkOptionRectsForPack(ctx.current.netState, ctx.packId, ctx.owner.inGame), ctx.packId) === 1);
}
