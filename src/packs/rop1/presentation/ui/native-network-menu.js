// @ts-check
/** Isolated native network (ranking) menu + explicit browser exit adapter.
 *
 * Contract: `.analysis/opencode/native-ranking-exit-local-contract.md`
 * (read-only APK audit; coordinates are original 240x400 logical px).
 * This module adds ONLY new disconnected ranking presentation state:
 * local no-record/info state 0 -> connect-consent state 1 ->
 * Pack-1 connecting state 3 (other packs retain offline state 2). It never edits app,
 * VM, storage, profile, audio, title, or sibling native-menu modules,
 * and never performs a server request, fetch, socket, SMS, phone, or
 * charge action. There are no timers, no retries over the wire, and no
 * save/profile/state writes from any path here.
 *
 * Provenance (contract sections):
 * - Entry `NetMenu_OnMsgOpen(0)` frees BGM and selects state 0; return
 *   retains main selection 3 and restores original BGM 8. Both cross
 *   the host boundary as intents (`entry-stop-bgm` / `return-main`);
 *   this module never owns a global player.
 * - State 0 shows `최고기록:NOT CLEAR` via the exact `%s:%s` format
 *   with bank ids 9/10, plus eligibility bank id 0, plus RTCM 13 확인.
 *   OK (-5/ASCII 5) -> state 1; CLR (-16) -> main. Any-point touch
 *   invokes OK across the full Pack-1 canvas (mask 0x1c01), including
 *   the cancel glyph area. The Pack-1 back key still returns to main.
 * - Pack-1 states 1/2 share geometry/input: message bank id 1 (consent)
 *   or 2 (retry), 예/아니오 at (90,192)/(150,192), p/RMGM[3]
 *   underline at (90+60*selected,205) anchor 0x11. Left/right (-3/-4, ASCII 4/6)
 *   toggles 0/1 with wrap. OK sel0 re-enters rank use (here: an
 *   connecting page 3 for Pack 1, with no server request); sel1 or
 *   CLR returns to main. Exact confirm touch rectangles are
 *   [65,y,55,25] and [120,y,55,25] with y=192=baseY+77
 *   (`MainFrame_checkPointSelectTwo`); different-option touch selects,
 *   same-option touch confirms (mask 0x206). Non-Pack-1 callers retain
 *   their previous y=226 layout and state-0 cancel touch.
 * - Rank-use error is state 2 (networkType 1), never SMS failure 12.
 *   State 12 (`네트워크 접속에 실패하였습니다.`) is a distinct generic
 *   failure branch and is NOT populated or mutated here.
 * - Original state 4 (live rows) and states 9/10/11 (SMS) are
 *   documented native service branches, never simulated with invented
 *   records.
 * - Exit: original main row 4 calls MC_knlExit directly with no native
 *   confirmation. The browser adapter below is explicitly labeled
 *   local instruction: the tab stays open and offers return. It never
 *   claims the tab closed, deletes saves, or calls a service.
 *
 * Browser-safe pure models; DOM work stays inside mount* (safe to
 * import in Node tests with a stub document).
 */

import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';
import { applyLogicalRect, styleLogicalStage, logicalPointForEvent } from './native-overlay-scale.js';
import { createNativeMenuPress } from './native-menu-press.js';

export const LOGICAL_WIDTH = 240;
export const LOGICAL_HEIGHT = 400;

/** Title-menu base Y (screenCenterY 200 - 0x33). */
export const NETWORK_BASE_Y = 149;
export const NETWORK_CENTER_X = 120;
/** In-game base Y (screenCenterY 200 - 0x55), independent of page. */
export const NETWORK_IN_GAME_BASE_Y = 115;
export const NETWORK_NONZERO_BASE_Y = NETWORK_IN_GAME_BASE_Y; // legacy export
export const NETWORK_MESSAGE_OFFSET = 0x0a;
export const NETWORK_OPTION_OFFSET = 0x4d;
export const NETWORK_UNDERLINE_OFFSET = 0x5a;

/** NetMenu_Render 0x58808..0x58818 branches on _bInGame; title is 149. */
export function networkBaseYForPack(/** @type {any} */ netState, /** @type {any} */ packId = 1, /** @type {any} */ inGame = false) {
  if (!Number.isInteger(netState) || netState < 0) {
    throw new RangeError(`native-network-menu: invalid state ${String(netState)}`);
  }
  return packId === 1 && inGame ? NETWORK_IN_GAME_BASE_Y : NETWORK_BASE_Y;
}

export function networkMessageYForPack(/** @type {any} */ netState, /** @type {any} */ packId = 1, /** @type {any} */ inGame = false) {
  return networkBaseYForPack(netState, packId, inGame) + NETWORK_MESSAGE_OFFSET;
}

export function networkOptionYForPack(/** @type {any} */ netState, /** @type {any} */ packId = 1, /** @type {any} */ inGame = false) {
  return networkBaseYForPack(netState, packId, inGame) + NETWORK_OPTION_OFFSET;
}

export function networkUnderlineYForPack(/** @type {any} */ netState, /** @type {any} */ packId = 1, /** @type {any} */ inGame = false) {
  return networkBaseYForPack(netState, packId, inGame) + NETWORK_UNDERLINE_OFFSET;
}

export function networkOptionRectsForPack(/** @type {any} */ netState, /** @type {any} */ packId = 1, /** @type {any} */ inGame = false) {
  const y = networkOptionYForPack(netState, packId, inGame);
  return Object.freeze([
    Object.freeze([65, y, 55, 25]),
    Object.freeze([120, y, 55, 25]),
  ]);
}

/** Pack-1 confirm option row Y (baseY + 0x4d). */
export const NETWORK_OPTION_Y = NETWORK_BASE_Y + NETWORK_OPTION_OFFSET;

// Approved ROP1-B136 (S08-01): the APK's MainFrame_isPointInZone 0x4db3c includes both upper edges; Pack 1 uses strict upper bounds (x < rx + w, y < ry + h), so the shared x=120 edge belongs to option 1 (No).
/** Pack-1 confirm touch rectangles ([x,y,w,h], strict upper bounds per Approved ROP1-B136). */
export const NETWORK_OPTION_RECTS = Object.freeze([
  Object.freeze([65, NETWORK_OPTION_Y, 55, 25]),
  Object.freeze([120, NETWORK_OPTION_Y, 55, 25]),
]);
/** Accessible option label anchors (p/RMGM[3] underline geometry). */
export const NETWORK_OPTION_LABEL_X = Object.freeze([90, 150]);
export const NETWORK_OPTION_LABEL_Y = NETWORK_OPTION_Y;
export const NETWORK_UNDERLINE_Y = NETWORK_BASE_Y + NETWORK_UNDERLINE_OFFSET;
export const NETWORK_UNDERLINE_ANCHOR = 0x11;
export const NETWORK_UNDERLINE_CHILD = 3;

/** Original centered text geometry (states 0/1/2). */
export const NETWORK_TEXT_WIDTH = 124;
export const NETWORK_RECORD_POS = Object.freeze({ x: 120, y: 159 });
export const NETWORK_MESSAGE_POS = Object.freeze({ x: 120, y: NETWORK_BASE_Y + NETWORK_MESSAGE_OFFSET });
export const NETWORK_ELIGIBILITY_POS = Object.freeze({ x: 120, y: 189 });
export const NETWORK_SINGLE_OK_POS = Object.freeze({ x: 120, y: 261 });

// Approved ROP1-B136 (S08-01): MainFrame_checkPointCancel 0x4dc94 is inclusive in the APK; Pack 1 uses strict upper bounds (188..237 x 368..397).
/** Legacy/browser cancel hit target; Pack-1 state 0 bypasses it. */
export const NETWORK_CANCEL_RECT = Object.freeze([188, 368, 50, 30]);
/** Full-frame any-point OK surface for state 0 (canvas only). */
export const NETWORK_STATE0_SURFACE = Object.freeze([0, 0, 240, 400]);

/** Main selection retained on return (original row 3: 순위보기). */
export const NETWORK_RETURN_SELECTION = 3;
/** Original BGM id restored on return. */
export const NETWORK_RETURN_BGM = 8;

/** Original rank-use network type (proves retry is state 2, not 12). */
export const NETWORK_RANK_USE_TYPE = 1;

/** Truthful default browser explanation (adapter text, NOT a bank id). */
export const DEFAULT_OFFLINE_EXPLANATION =
  '원본 순위 서버 연결은 이 웹앱에서 지원하지 않습니다. 요청을 보내지 않았습니다.';

/** Explicit local exit instruction (never claims the tab was closed). */
export const EXIT_INSTRUCTION =
  '브라우저 탭은 그대로 열려 있습니다. 탭을 닫으면 플레이가 종료됩니다.';
export const EXIT_RETURN_LABEL = '돌아가기';

// Approved ROP1-B136 (S08-01): the APK's MainFrame_isPointInZone 0x4db3c includes x=rx+w and y=ry+h; Pack 1 uses strict upper bounds (x < rx + w, y < ry + h).
/** Point-in-rect test (strict upper bounds for Pack 1 per Approved ROP1-B136). */
export function pointInRect(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ rect, /** @type {any} */ packId = 1) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const [rx, ry, w, h] = rect;
  if (packId !== 1) return x >= rx && x <= rx + w && y >= ry && y <= ry + h;
  return x >= rx && x < rx + w && y >= ry && y < ry + h;
}

/** True when (x,y) lies outside the 240x400 canvas (page margins). */
export function isOutsideCanvas(/** @type {any} */ x, /** @type {any} */ y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return true;
  return x < 0 || x > LOGICAL_WIDTH || y < 0 || y > LOGICAL_HEIGHT;
}

/** Underline anchor X for the selected confirm option (90+60*sel). */
export function optionUnderlineX(/** @type {any} */ sel) {
  if (sel !== 0 && sel !== 1) throw new RangeError(`native-network-menu: option ${String(sel)} must be 0 or 1`);
  return 90 + 60 * sel;
}

// Approved ROP1-B136 (S08-01): MainFrame_checkPointSelectTwo 0x4dda0 gives x=120 to Yes in the APK; strict upper bounds give shared x=120 to No.
/** Confirm option id at a logical point, or null (first rect wins). */
export function optionIdAtPoint(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ rects = NETWORK_OPTION_RECTS, /** @type {any} */ packId = 1) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (let i = 0; i < rects.length; i++) {
    if (pointInRect(x, y, rects[i], packId)) return i;
  }
  return null;
}

const VALID_KEYS = Object.freeze(['left', 'right', 'ok', 'back']);

function assertKey(/** @type {any} */ key) {
  if (!VALID_KEYS.includes(key)) throw new RangeError(`native-network-menu: unknown key ${String(key)}`);
  return key;
}

/** Normalize canonical keys and native/ASCII numeric codes. */
export function normalizeNetworkKey(/** @type {any} */ key) {
  if (typeof key === 'string') return assertKey(key);
  if (key === -5 || key === 5) return 'ok';
  if (key === -3 || key === 4) return 'left';
  if (key === -4 || key === 6) return 'right';
  if (key === -16) return 'back';
  if (key === -1 || key === 2 || key === -2 || key === 8) return null;
  return null;
}

/** @type {any} */
const KEY_TO_ACTION = Object.freeze({
  ArrowLeft: 'left', 4: 'left',
  ArrowRight: 'right', 6: 'right',
  Enter: 'ok', ' ': 'ok', 5: 'ok',
  Escape: 'back',
});

/**
 * Map a DOM key/legacy numeric key to a canonical menu key or null.
 *
 * Pack 1 (`pack1CodeKeys`, MainActivity.toWipiKey classes.dex code_item
 * 0x3d634) forwards KEYCODE_4/5/6 as the phone digits '4'/'5'/'6'
 * (0x34/0x35/0x36), KEYCODE_DPAD_LEFT/RIGHT as -3/-4 and KEYCODE_BACK as
 * -16. A numeric keypad digit with NumLock off arrives as Clear/End/Home/
 * PageUp (Numpad5 -> key 'Clear'), and a non-US layout can type a non-digit
 * key on the same physical key, so the physical event.code is normalized to
 * the phone digit when the typed key is not the native '*'/'#' wildcard.
 * NetMenu_KeyPressed 0x5939c accepts -3/0x34 and -4/0x36 to toggle
 * _iNetworkSel 0x8f960 and -5/0x35 to confirm (0x593f4..0x593fc,
 * 0x5946c..0x594a8). Packs 2-6 keep the event.key-only mapping.
 */
export function keyForEvent(/** @type {any} */ event, /** @type {any} */ pack1CodeKeys = false) {
  if (!event) return null;
  if (pack1CodeKeys === true && typeof event === 'object'
    && event.key !== '*' && event.key !== '#') {
    // S22-K01 rule (1): literal '*'/'#' are the phone's * and # keys on
    // key-down (Shift+8/Shift+3); the digit codes below keep their actions.
    const code = typeof event.code === 'string' ? event.code : '';
    const digit = /^(?:Digit|Numpad)([456])$/.exec(code);
    if (digit) return KEY_TO_ACTION[digit[1]];
    if (code === 'ArrowLeft') return 'left';
    if (code === 'ArrowRight') return 'right';
    if (code === 'Escape') return 'back';
  }
  if (Object.hasOwn(KEY_TO_ACTION, event.key)) return KEY_TO_ACTION[event.key];
  return null;
}

/** True when a keydown target natively activates on Enter/Space. */
export function isNativeActivatableTarget(/** @type {any} */ target) {
  if (!target || typeof target !== 'object') return false;
  const rawName = typeof target.tagName === 'string'
    ? target.tagName
    : (typeof target.tag === 'string' ? target.tag : '');
  const name = String(rawName).toUpperCase();
  if (name === 'BUTTON' || name === 'A') return true;
  if (typeof target.closest === 'function') {
    try {
      return target.closest('button, a[href]') !== null && target.closest('button, a[href]') !== undefined;
    } catch {
      return false;
    }
  }
  return false;
}

/** True for text-editing targets where menu keys must not intrude. */
export function isEditingTarget(/** @type {any} */ target) {
  if (!target || typeof target !== 'object') return false;
  const rawName = typeof target.tagName === 'string'
    ? target.tagName
    : (typeof target.tag === 'string' ? target.tag : '');
  const name = String(rawName).toUpperCase();
  if (name === 'INPUT' || name === 'TEXTAREA' || name === 'SELECT') return true;
  if (target.isContentEditable === true) return true;
  if (typeof target.getAttribute === 'function') {
    try {
      if (target.getAttribute('contenteditable') === 'true') return true;
    } catch {
      return false;
    }
  }
  return false;
}

function returnMainIntent(/** @type {any} */ reason) {
  return Object.freeze({
    type: 'return-main',
    selection: NETWORK_RETURN_SELECTION,
    restoreBgm: NETWORK_RETURN_BGM,
    reason,
  });
}

function offlineResultIntent(/** @type {any} */ from) {
  return Object.freeze({
    type: 'offline-result',
    from,
    networkType: NETWORK_RANK_USE_TYPE,
    sentRequest: false,
    charged: false,
  });
}

export const PAINT_STARTED_AT = Symbol('nativeNetworkMenuPaintStartedAt');

const PACK1_CONNECT_TIMER_MS = 100;
const PACK1_TIMER_EARLY_ADMIT_MS = 10;
const PACK1_CONNECT_TIMEOUT_MS = 60000;
const PACK1_CONNECT_RENDER_FALLBACK = 2;

/**
 * Approved ROP1-B09: connecting keeps the native key lock except Back, which
 * uses the ordinary ranking return. Strict-original restores the native lock
 * for every key (the offline bridge never reports failure).
 */
function connectingKeyAllowed(/** @type {any} */ action, /** @type {any} */ policy) {
  if (action !== 'back') return false;
  if (!policy.isEnabled('ROP1-B09')) return false;
  policy.patchFired({
    id: 'ROP1-B09',
    site: 'nativeNetworkMenu.pressKey.connectingBack',
    detail: { netState: 3 },
  });
  return true;
}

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
/** Selection/view signature: changes exactly on menu navigation. */
export function selectionSignature(/** @type {any} */ state) {
  if (!state || state.kind !== 'network-menu') throw new TypeError('native-network-menu: state required');
  return JSON.stringify({ netState: state.netState, sel: state.sel });
}

/** Control id of the current selection for focus transfer on rebuild. */
export function selectedControlId(/** @type {any} */ state) {
  if (!state || state.kind !== 'network-menu') throw new TypeError('native-network-menu: state required');
  if (state.netState === 0) return 'network-ok';
  if (state.netState === 3 && state.owner.packId === 1) return 'cancel';
  return `network-opt-${state.sel}`;
}

/** Accessible control descriptors for the current state. */
export function describeControls(/** @type {any} */ state) {
  if (!state || state.kind !== 'network-menu') throw new TypeError('native-network-menu: state required');
  if (state.netState === 5) return Object.freeze([]);
  // S23-V01: NetMenu_Render 0x587e8 draws only bank strings on these pages (page 0: RTCM 13 '확인' at 0x58994; pages 1/2: RTCM 11/12 '예'/'아니오' at 0x58af4/0x58b44), so pack-1 controls are named with the drawn text only, never the port-only adapter sentences; packs 2-6 keep the longer descriptions.
  const pack1DrawnLabels = state.owner.packId === 1;
  const controls = [];
  if (state.netState === 0) {
    controls.push({
      id: 'network-ok',
      label: pack1DrawnLabels ? '확인' : '확인: 순위 접속 확인으로',
      rect: [...NETWORK_STATE0_SURFACE],
      role: 'button',
    });
  } else if (state.netState !== 3 || state.owner.packId !== 1) {
    const optionRects = networkOptionRectsForPack(state.netState, state.owner.packId, state.owner.inGame);
    controls.push({
      id: 'network-opt-0',
      label: pack1DrawnLabels ? '예' : (state.netState === 1 ? '예: 순위 접속 시도' : '예: 다시 접속 시도'),
      rect: [...optionRects[0]],
      role: 'button',
    });
    controls.push({
      id: 'network-opt-1',
      label: pack1DrawnLabels ? '아니오' : '아니오: 메인 선택으로',
      rect: [...optionRects[1]],
      role: 'button',
    });
  }
  if (state.netState !== 0 || state.owner.packId !== 1) {
    controls.push({ id: 'cancel', label: '취소', rect: [...NETWORK_CANCEL_RECT], role: 'button' });
  }
  return Object.freeze(controls);
}

// ---------------------------------------------------------------------------
// Explicit browser exit adapter (local instruction, truthful return)
// ---------------------------------------------------------------------------

/** Frozen exit panel model: instruction + return control, nothing else. */
export function describeExitPanel() {
  return Object.freeze({
    kind: 'exit-adapter',
    instruction: EXIT_INSTRUCTION,
    returnLabel: EXIT_RETURN_LABEL,
    closesTab: false,
    deletesSaves: false,
    usesNetwork: false,
  });
}

/** Exit adapter result for root integration (truthful local return). */
export function exitReturnIntent() {
  return Object.freeze({
    type: 'return-main',
    selection: 4,
    restoreBgm: NETWORK_RETURN_BGM,
    reason: 'exit-adapter-return',
    closesTab: false,
  });
}

// ---------------------------------------------------------------------------
// Accessible mounts (injected document only)
// ---------------------------------------------------------------------------

function clearNode(/** @type {any} */ node) {
  if (typeof node.replaceChildren === 'function') { node.replaceChildren(); return; }
  while (node.firstChild) node.removeChild(node.firstChild);
}

/**
 * Mount real accessible positioned controls for the network menu.
 * `hooks` are `{ onIntent(intent), onChange(state) }` (both optional).
 * Returns `{ element, refresh, unmount, activateControl }`. Buttons are
 * normalized hit boxes over the 240x400 stage; Enter/Space on a focused
 * button keeps native activation exactly once (click path only).
 * Unmount invalidates the controller so stale paints never commit.
 */
export function mountNativeNetworkMenu(/** @type {any} */ doc, /** @type {any} */ container, /** @type {any} */ controller, /** @type {any} */ hooks = {}) {
  const ctx = createNetworkMountContext(doc, container, controller, hooks);
  return {
    element: ctx.stage,
    refresh: ctx.refresh,
    unmount: () => unmountNetworkMenu(ctx),
    activateControl: (/** @type {any} */ id) => activateNetworkControl(ctx, id),
  };
}

function createNetworkMountContext(/** @type {any} */ doc, /** @type {any} */ container, /** @type {any} */ controller, /** @type {any} */ hooks) {
  if (!doc || typeof doc.createElement !== 'function') throw new TypeError('native-network-menu: document required');
  if (!container) throw new TypeError('native-network-menu: container required');
  if (!controller || typeof controller.touch !== 'function') throw new TypeError('native-network-menu: controller required');
  const {
    onIntent = null,
    onChange = null,
    isSuspended = null,
    onNativePointerPress = null,
    pointForEvent = null,
    patchPolicy = null,
    policy = null,
  } = hooks;
  /** @type {any} */
  const ctx = {
    doc,
    container,
    controller,
    disposed: false,
    isSuspended,
    lastSignature: selectionSignature(controller.state),
    onIntent,
    onChange,
    onNativePointerPress,
    pointForEvent,
    policy: patchPolicy ?? policy ?? controller.policy ?? getActivePatchPolicy(),
    press: null,
    stage: null,
    refresh: null,
    emit: null,
    onKeyDown: null,
    onStageClick: null,
  };
  ctx.stage = createNetworkMountStage(ctx);
  container.append(ctx.stage);
  ctx.refresh = () => refreshNetworkMenuMount(ctx);
  ctx.emit = (/** @type {any} */ result) => emitNetworkMountResult(ctx, result);
  ctx.onKeyDown = (/** @type {any} */ event) => handleNetworkKeyDown(ctx, event);
  ctx.onStageClick = (/** @type {any} */ event) => handleNetworkStageClick(ctx, event);
  ctx.press = controller.state.owner.packId === 1
    ? createNativeMenuPress(ctx.stage, (/** @type {any} */ x, /** @type {any} */ y) => ctx.emit(controller.touch(x, y)), {
      isSuspended: () => ctx.disposed || isNetworkMountSuspended(ctx),
      onActivate: onNativePointerPress,
      // Strict-original keeps the native float touch margin through the shared
      // inverse viewport transform instead of the draw-origin projection.
      pointForEvent: networkMountPolicyPointForEvent(ctx),
    })
    : null;
  if (typeof ctx.stage.addEventListener === 'function') {
    ctx.stage.addEventListener('keydown', ctx.onKeyDown);
    ctx.stage.addEventListener('click', ctx.onStageClick);
  }
  if (ctx.press) ctx.stage.addEventListener('pointerdown', ctx.press.down);
  ctx.refresh();
  return ctx;
}

function createNetworkMountStage(/** @type {any} */ ctx) {
  const { doc, controller } = ctx;
  const stage = doc.createElement('div');
  stage.setAttribute('data-native-network-menu', 'stage');
  stage.setAttribute('role', 'menu');
  // S23-V01: NetMenu_Render 0x587e8 draws only bank strings on these pages, so the pack-1 stage is named '순위 메뉴' only and the offline explanation is never exposed; packs 2-6 keep the explanation in the label.
  try {
    stage.setAttribute('aria-label', controller.state.owner.packId === 1
      ? '순위 메뉴'
      : `순위 메뉴. ${controller.offlineExplanation}`);
  } catch {
    stage.setAttribute('aria-label', '순위 메뉴');
  }
  if (stage.style) {
    styleLogicalStage(stage);
    stage.style.background = 'transparent';
    stage.style.backgroundColor = 'transparent';
    if (controller.state.owner.packId === 1) stage.style.pointerEvents = 'auto';
  }
  return stage;
}

function isNetworkMountSuspended(/** @type {any} */ ctx) {
  return typeof ctx.isSuspended === 'function' ? ctx.isSuspended() === true : false;
}

// Approved ROP1-B86 (S22-R3-01-net): the APK truncates the draw margin but keeps a float touch margin; the port projects every ranking row through the draw origin.
function networkMountPolicyPointForEvent(/** @type {any} */ ctx) {
  if (typeof ctx.pointForEvent !== 'function' || !ctx.policy.isEnabled('ROP1-B86')) return null;
  return (/** @type {any} */ event) => {
    const point = ctx.pointForEvent(event);
    if (point) {
      ctx.policy.patchFired({
        id: 'ROP1-B86',
        site: 'nativeNetworkMenu.mount.pointerdown',
        detail: { x: point.x, y: point.y },
      });
    }
    return point;
  };
}

function emitNetworkMountResult(/** @type {any} */ ctx, /** @type {any} */ result) {
  if (ctx.disposed) return;
  if (result.intent && typeof ctx.onIntent === 'function') ctx.onIntent(result.intent);
  if (result.changed && typeof ctx.onChange === 'function') ctx.onChange(result.next);
  ctx.refresh();
}

function activateNetworkMountRect(/** @type {any} */ ctx, /** @type {any} */ rect, /** @type {any} */ event = null) {
  if (ctx.press?.swallowClick(event)) return;
  if (ctx.disposed) return;
  if (isNetworkMountSuspended(ctx)) return;
  // Approved ROP1-B136 (S08-01): strict upper bounds give shared x=120 to option 1 (No).
  const point = ctx.controller.state.owner.packId === 1 ? logicalPointForEvent(event, ctx.stage) : null;
  const cx = point?.x ?? rect[0] + rect[2] / 2;
  const cy = point?.y ?? rect[1] + rect[3] / 2;
  ctx.emit(ctx.controller.touch(cx, cy));
}

function handleNetworkStageClick(/** @type {any} */ ctx, /** @type {any} */ event) {
  if (ctx.press?.swallowClick(event)) return;
  if (ctx.disposed || isNetworkMountSuspended(ctx) || ctx.controller.state.owner.packId !== 1 || event.target !== ctx.stage) return;
  // Approved ROP1-B136 (S08-01): the APK's MainFrame_isPointInZone 0x4db48..0x4db68 includes the CSS-excluded edges; Pack 1 uses strict upper bounds.
  const point = logicalPointForEvent(event, ctx.stage);
  if (point) ctx.emit(ctx.controller.touch(point.x, point.y));
}

function isOwnedNetworkControlTarget(/** @type {any} */ ctx, /** @type {any} */ target) {
  if (!isNativeActivatableTarget(target)) return false;
  if (target?.isConnected === false || target?.disabled === true) return false;
  if (typeof ctx.stage.contains === 'function') {
    try {
      if (ctx.stage.contains(target) === true) return true;
    } catch {
      /* expected: injected document stubs may omit a working contains() */
    }
  }
  if (Array.isArray(ctx.stage.children) && ctx.stage.children.includes(target)) return true;
  for (let node = target; node; node = node.parent ?? node.parentNode ?? null) {
    if (node === ctx.stage) return true;
  }
  return false;
}

function isNativeConfirmKey(/** @type {any} */ event) {
  return event.key === 'Enter' || event.key === ' '
    || event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space';
}

function networkKeyDownBlocked(/** @type {any} */ ctx, /** @type {any} */ event) {
  if (ctx.disposed) return true;
  if (isNetworkMountSuspended(ctx)) return true;
  if (!event || event.defaultPrevented === true) return true;
  if (event.isComposing === true) return true;
  if (event.ctrlKey === true || event.metaKey === true || event.altKey === true) return true;
  return isEditingTarget(event.target);
}

function networkKeyDownAction(/** @type {any} */ ctx, /** @type {any} */ event) {
  // MainActivity.dispatchKeyEvent 0x3d574 / toWipiKey 0x3d634 maps
  // KEYCODE_ENTER to -5 and delivers each key-down directly to
  // NetMenu_KeyPressed 0x5939c without MainFrame_setTouchPoint 0x4df0c.
  const pack1 = ctx.controller.state.owner.packId === 1;
  const pack1ButtonConfirm = pack1 && isNativeConfirmKey(event) && isOwnedNetworkControlTarget(ctx, event.target);
  const action = keyForEvent(event, pack1) ?? (pack1ButtonConfirm ? 'ok' : null);
  if (action === null) return null;
  const isEnterSpace = event.key === 'Enter' || event.key === ' ';
  if (action === 'ok' && isEnterSpace && isNativeActivatableTarget(event.target) && !pack1ButtonConfirm) return null;
  return action;
}

function handleNetworkKeyDown(/** @type {any} */ ctx, /** @type {any} */ event) {
  if (networkKeyDownBlocked(ctx, event)) return;
  const action = networkKeyDownAction(ctx, event);
  if (action === null) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (typeof event.stopPropagation === 'function') event.stopPropagation();
  ctx.emit(ctx.controller.pressKey(action));
}

function styleNetworkControlButton(/** @type {any} */ button, /** @type {any} */ rect) {
  applyLogicalRect(button, rect);
  button.style.padding = '0';
  button.style.margin = '0';
  button.style.border = '0';
  button.style.minWidth = '0';
  button.style.minHeight = '0';
  button.style.boxSizing = 'border-box';
  button.style.overflow = 'hidden';
  // Visually transparent hit area: original art stays visible.
  // Accessible names stay via aria-label/textContent; exact rects kept.
  button.style.background = 'transparent';
  button.style.backgroundColor = 'transparent';
  button.style.color = 'transparent';
  button.style.boxShadow = 'none';
  button.style.textShadow = 'none';
  button.style.outline = 'none';
}

function createNetworkControlButton(/** @type {any} */ ctx, /** @type {any} */ control, /** @type {any} */ byId) {
  const button = ctx.doc.createElement('button');
  button.setAttribute('type', 'button');
  button.setAttribute('data-control', control.id);
  button.setAttribute('aria-label', control.label);
  if (typeof button.textContent === 'string' || 'textContent' in button) button.textContent = control.label;
  if (button.style) styleNetworkControlButton(button, control.rect);
  const rect = control.rect;
  button.addEventListener('click', (/** @type {any} */ event) => activateNetworkMountRect(ctx, rect, event));
  byId.set(control.id, button);
  return button;
}

function restoreNetworkStageFocus(/** @type {any} */ ctx, /** @type {any} */ state, /** @type {any} */ byId, /** @type {any} */ focusedId, /** @type {any} */ selectionChanged) {
  const targetId = selectionChanged ? selectedControlId(state) : focusedId;
  const restore = (targetId !== null && byId.get(targetId)) || byId.get(selectedControlId(state));
  if (restore && typeof restore.focus === 'function') {
    try {
      restore.focus();
    } catch {
      /* expected: focus is best-effort on detached or stubbed hosts */
    }
  }
}

function refreshNetworkMenuMount(/** @type {any} */ ctx) {
  if (ctx.disposed) return;
  const { controller, doc, stage } = ctx;
  const state = controller.state;
  const signature = selectionSignature(state);
  const selectionChanged = signature !== ctx.lastSignature;
  ctx.lastSignature = signature;
  const focusedId = focusedNetworkControlId(ctx);
  const stageHadFocus = focusedId !== null || doc.activeElement === stage;
  clearNode(stage);
  const byId = new Map();
  for (const control of describeControls(state)) {
    stage.append(createNetworkControlButton(ctx, control, byId));
  }
  if (stageHadFocus) restoreNetworkStageFocus(ctx, state, byId, focusedId, selectionChanged);
}

function focusedNetworkControlId(/** @type {any} */ ctx) {
  const active = ctx.doc.activeElement;
  if (!active || typeof active !== 'object') return null;
  let node = active;
  let found = null;
  while (node) {
    if (node === ctx.stage) return found;
    if (found === null && typeof node.getAttribute === 'function') {
      try {
        const id = node.getAttribute('data-control');
        if (typeof id === 'string' && id.length > 0) found = id;
      } catch {
        return null;
      }
    }
    node = node.parent ?? node.parentNode ?? null;
  }
  return null;
}

function activateNetworkControl(/** @type {any} */ ctx, /** @type {any} */ id) {
  if (ctx.disposed) return null;
  // NetMenu_KeyPressed 0x593cc/0x59408 keeps retired Yes/No inputs locked on page 3.
  if (ctx.controller.state.owner.packId === 1 && ctx.controller.state.netState === 3
    && (id === 'network-opt-0' || id === 'network-opt-1')) return null;
  const control = describeControls(ctx.controller.state).find((/** @type {any} */ entry) => entry.id === id);
  if (!control) throw new RangeError(`native-network-menu: no control ${String(id)}`);
  activateNetworkMountRect(ctx, control.rect);
  return id;
}

function unmountNetworkMenu(/** @type {any} */ ctx) {
  if (ctx.disposed) return;
  ctx.disposed = true;
  const { stage } = ctx;
  if (typeof stage.removeEventListener === 'function') {
    stage.removeEventListener('keydown', ctx.onKeyDown);
    stage.removeEventListener('click', ctx.onStageClick);
  }
  if (ctx.press) stage.removeEventListener('pointerdown', ctx.press.down);
  clearNode(stage);
  ctx.controller.invalidate();
  try {
    ctx.container.removeChild(stage);
  } catch {
    /* expected: stage may already be detached from the host container */
  }
}

/**
 * Mount the explicit local exit adapter: one instruction plus one
 * return control. The panel never closes the tab, deletes saves, or
 * calls a service; activation emits the truthful local return intent.
 */
export function mountNativeExitAdapter(/** @type {any} */ doc, /** @type {any} */ container, /** @type {any} */ hooks = {}) {
  if (!doc || typeof doc.createElement !== 'function') throw new TypeError('native-network-menu: document required');
  if (!container) throw new TypeError('native-network-menu: container required');
  const { onIntent = null } = hooks;
  const panel = describeExitPanel();

  const stage = doc.createElement('div');
  stage.setAttribute('data-native-exit-adapter', 'stage');
  stage.setAttribute('role', 'dialog');
  stage.setAttribute('aria-label', '게임 종료 안내');
  if (stage.style) styleLogicalStage(stage);
  container.append(stage);
  let disposed = false;

  const note = doc.createElement('p');
  if (typeof note.textContent === 'string' || 'textContent' in note) note.textContent = panel.instruction;
  stage.append(note);

  const button = doc.createElement('button');
  button.setAttribute('type', 'button');
  button.setAttribute('data-control', 'exit-return');
  button.setAttribute('aria-label', panel.returnLabel);
  if (typeof button.textContent === 'string' || 'textContent' in button) button.textContent = panel.returnLabel;
  button.addEventListener('click', () => {
    if (disposed) return;
    if (typeof onIntent === 'function') onIntent(exitReturnIntent());
  });
  stage.append(button);

  const unmount = () => {
    if (disposed) return;
    disposed = true;
    clearNode(stage);
    try { container.removeChild(stage); } catch { /* expected: adapter stage already detached */ }
  };

  return { element: stage, unmount, panel };
}
