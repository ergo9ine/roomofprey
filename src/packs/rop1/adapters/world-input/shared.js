// @ts-check
/**
 * Pack-1 (`검은방`) world-input lane — lane helpers, host accessors and native key/zone constants.
 *
 * Extracted from `../world-input.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { getActiveGamePack } from '../../../../game/active-pack.js';
import {
  LEFT_SOFTKEY_ZONE,
  clampTouchToFrame,
  isLeftSoftkeyPoint,
  isPrimaryPointerButton,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1WallNow,
} from '../state.js';

export {
  LEFT_SOFTKEY_ZONE,
  clampTouchToFrame,
  isLeftSoftkeyPoint,
  isPrimaryPointerButton,
};

// ------------------------------- constants -------------------------------

/** Native `MainFrame_checkPointSoftKey2` 0x4db78 skip zone (inclusive). */
export const NATIVE_SKIP_SOFTKEY_ZONE = Object.freeze({ x0: 198, x1: 238, y0: 383, y1: 398 });
/** Native `MainFrame_checkPointSoftKey2` phase-9 MENU zone (inclusive). */
export const NATIVE_CHOICE_SOFTKEY_ZONE = Object.freeze({ x0: 198, x1: 238, y0: 383, y1: 398 });
/** Pack-1 strict-upper-bound phase-9 MENU zone (Approved ROP1-B145). */
export const STRICT_CHOICE_SOFTKEY_ZONE = Object.freeze({ x0: 198, x1: 237, y0: 383, y1: 397 });

/** Native action name -> `GameFrame_KeyReleased` raw key (0x3d048 family). */
export const RELEASE_ACTION_NATIVE_KEY = Object.freeze(Object.assign(Object.create(null), {
  left: -3,
  right: -4,
  up: -1,
  down: -2,
  confirm: -5,
  cancel: -16,
  inventory: -16,
  transfer: -16,
  chars: 55,
  keywords: 57,
  quicksave: 48,
  'cursor-reset': 49,
  'cycle-item': 51,
  minimap: 42,
  skip: 35,
}));

/** Non-direction keys whose raw code the room history reports. */
export const KEY_KIND_NATIVE_KEY = Object.freeze(Object.assign(Object.create(null), {
  reset: 49,
  cycle: 51,
  hash: 35,
  quicksave: 48,
}));

/** Physical `event.code` candidates for one native room key-up. */
export const CODE_RELEASE_CANDIDATES = Object.freeze(Object.assign(Object.create(null), {
  KeyI: [-16],
  KeyT: [-16],
  Escape: [-16],
  KeyC: [55],
  NumpadMultiply: [42],
  NumpadSubtract: [35],
  ArrowUp: [-1],
  ArrowDown: [-2],
  ArrowLeft: [-3],
  ArrowRight: [-4],
  Enter: [-5],
  NumpadEnter: [-5],
  Space: [-5],
}));

/** Character/`event.key` candidates for one code-less native room key-up. */
export const KEY_RELEASE_CANDIDATES = Object.freeze(Object.assign(Object.create(null), {
  '*': [42],
  '#': [35],
  Enter: [-5],
  ' ': [-5],
  Escape: [-16],
  i: [-16],
  I: [-16],
  'ㅑ': [-16],
  t: [-16],
  T: [-16],
  'ㅅ': [-16],
  c: [55],
  C: [55],
  'ㅊ': [55],
  ArrowUp: [-1],
  ArrowDown: [-2],
  ArrowLeft: [-3],
  ArrowRight: [-4],
}));

/** Plain digit -> native phone key (Shift+8/Shift+3 add the phone '*','#'). */
export const DIGIT_RELEASE_KEY = Object.freeze(Object.assign(Object.create(null), {
  2: 56,
  4: 52,
  6: 54,
  8: 50,
  5: 53,
  7: 55,
  9: 57,
  0: 48,
  1: 49,
  3: 51,
}));

/** Stored room keys the B231 handoff drops before an event owns the frame. */
export const ROOM_DROPPED_KEY_KINDS = new Set(['menu', 'quicksave', 'reset', 'cycle']);

/** Direction keys released by action name or raw native key (B06). */
export const RELEASED_DIRECTION_BY_ACTION = Object.freeze(Object.assign(Object.create(null), {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
}));
export const RELEASED_DIRECTION_BY_RAW_KEY = Object.freeze(Object.assign(Object.create(null), {
  '-3': [-1, 0],
  '-4': [1, 0],
  '-1': [0, -1],
  '-2': [0, 1],
  52: [-1, 0],
  54: [1, 0],
  50: [0, -1],
  56: [0, 1],
}));

/** Non-dialogue EventMgr waits that own their panel (pack 2-6 notice text). */
export const WAIT_NOTICE_TEXT = Object.freeze(Object.assign(Object.create(null), {
  select: '선택지에서 직접 고르세요.',
  minigame: '미니게임을 진행하세요.',
  gameover: '게임 오버 확인 버튼으로 계속하세요.',
  credits: '크레딧 메뉴 버튼으로 계속하세요.',
}));

// ---------------------------- policy helpers -----------------------------

/**
 * Normalize a policy seam argument: a bare PatchPolicy, a `{ policy }` deps
 * bag, a host context `c`, or null all resolve through the canonical Pack-1
 * helpers (which fall back to `getActivePatchPolicy()`).
 * @param {any} source
 * @returns {any}
 */
export function lanePolicyContext(source) {
  if (source && typeof source.isEnabled === 'function' && typeof source.patchFired === 'function') {
    return { state: { policy: { value: source } } };
  }
  const policy = source && typeof source === 'object' ? source.policy : null;
  if (policy && typeof policy.isEnabled === 'function') {
    return { state: { policy: { value: policy } } };
  }
  return source && typeof source === 'object' ? source : null;
}

/**
 * True when canonical Pack-1 patch `id` is enabled for this seam argument.
 * @param {any} source
 * @param {string} id
 * @returns {boolean}
 */
export function lanePatchEnabled(source, id) {
  return rop1PatchEnabled(lanePolicyContext(source), id);
}

/**
 * Emit `patchFired` telemetry for an enabled canonical Pack-1 patch.
 * @param {any} source
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @param {boolean} [visual]
 * @returns {boolean}
 */
export function laneFirePatch(source, id, site, detail = null, visual = false) {
  return rop1FirePatch(lanePolicyContext(source), id, site, detail, visual);
}

// ----------------------------- state helpers -----------------------------

/** @param {any} c */
export function stateOf(c) {
  return c?.state ?? null;
}

/** @param {any} c */
export function screenOf(c) {
  return stateOf(c)?.screen ?? null;
}

/** @param {any} c */
export function sessionOf(c) {
  return stateOf(c)?.session?.session ?? null;
}

/** @param {any} c */
export function requestOf(c) {
  return stateOf(c)?.session?.request ?? 0;
}

/** @param {any} c */
export function menuOf(c) {
  return stateOf(c)?.menu ?? null;
}

/** @param {any} c */
export function quicksaveOf(c) {
  return stateOf(c)?.quicksave ?? null;
}

/** @param {any} c */
export function assetsOf(c) {
  return stateOf(c)?.assets ?? null;
}

/** @param {any} c */
export function minigameOf(c) {
  return stateOf(c)?.minigame ?? null;
}

/** @param {any} c */
export function chromeOf(c) {
  return stateOf(c)?.chrome ?? null;
}

/**
 * Active Pack id in host order: boot/runtime pack, live session pack, the
 * explicit state field, then the process-wide registry default.
 * @param {any} source
 * @returns {number}
 */
export function lanePackId(source) {
  if (Number.isInteger(source)) return source;
  const boot = source?.runtime?.gamePack ?? source?.ports?.gamePack;
  if (boot && Number.isInteger(boot.id)) return boot.id;
  const live = source?.state?.session?.session?.gamePack;
  if (live && Number.isInteger(live.id)) return live.id;
  const stored = source?.state?.session?.gamePackId;
  if (Number.isInteger(stored)) return stored;
  const active = getActiveGamePack();
  return Number.isInteger(active?.id) ? active.id : 1;
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {boolean}
 */
export function gateCurrent(c, token) {
  return c?.gate?.isCurrent?.(token) === true;
}

/**
 * @param {number} x
 * @param {number} y
 * @param {{ x0: number, x1: number, y0: number, y1: number }} zone
 * @returns {boolean}
 */
export function pointInZone(x, y, zone) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1;
}

/**
 * A point is inside one native axis window. `strictUpper` is Pack 1's
 * exclusive upper bound; the APK accepts `show + size` inclusively.
 * @param {number} value
 * @param {number} show
 * @param {number} size
 * @param {boolean} strictUpper
 * @returns {boolean}
 */
export function tapInsideAxis(value, show, size, strictUpper) {
  if (value < show) return false;
  return strictUpper ? value < show + size : value <= show + size;
}

/**
 * Hotspot-tap mode decision (host regression seam): an item tap enters
 * item-use mode only while use mode is armed. After key-1 cursor reset the
 * slot/type memory stays selected but the tap is an ordinary inspect that
 * honors cursorType 0 — it must not reactivate use mode or touch the actor.
 * @param {any} armedSlot
 * @param {boolean} useArmed
 * @returns {boolean}
 */
export function tapUsesItem(armedSlot, useArmed) {
  return armedSlot !== null && armedSlot !== undefined && useArmed === true;
}

// --------------------------- cross-lane seams ----------------------------

/**
 * Call another lane's public seam. Missing lanes are inert so standalone
 * harnesses can exercise one lane without a full host stack.
 * @param {any} c
 * @param {string} name
 * @param {...any} args
 * @returns {any}
 */
export function callLane(c, name, ...args) {
  const fn = c?.api?.[name];
  return typeof fn === 'function' ? fn(...args) : undefined;
}

/**
 * @param {any} c
 * @param {string} message
 * @returns {void}
 */
export function notifyVia(c, message) {
  const notify = c?.api?.notify ?? c?.api?.showNotice;
  if (typeof notify === 'function') notify.call(c.api, message);
}

/**
 * Resolve a shared host handle from the lane API, runtime, or ports.
 * @param {any} c
 * @param {string} key
 * @returns {any}
 */
export function hostHandleOf(c, key) {
  const fromApi = c?.api?.[key];
  if (typeof fromApi === 'function') {
    try {
      return fromApi();
    } catch {
      /* expected: a detached owner accessor may reject before mount */
      return null;
    }
  }
  if (fromApi) return fromApi;
  const raw = c?.[key] ?? c?.runtime?.[key] ?? c?.ports?.[key] ?? null;
  return typeof raw === 'function' ? raw() : raw;
}

/** @param {any} c */
export function nativeMenuOf(c) {
  return hostHandleOf(c, 'nativeMenu');
}

/** @param {any} c */
export function nativeMenuIsOpen(c) {
  const direct = c?.api?.nativeMenuIsOpen;
  if (typeof direct === 'function') return direct() === true;
  return nativeMenuOf(c)?.isOpen?.() === true;
}

/** @param {any} c */
export function nativeMenuSnapshot(c) {
  const direct = c?.api?.nativeMenuSnapshot;
  if (typeof direct === 'function') return direct();
  return nativeMenuOf(c)?.snapshot?.() ?? null;
}

/** @param {any} c */
export function minimapIsOpen(c) {
  const direct = c?.api?.minimapIsOpen;
  if (typeof direct === 'function') return direct() === true;
  return hostHandleOf(c, 'minimapController')?.isOpen?.() === true;
}

/** @param {any} c */
export function paintOwnerOf(c) {
  const raw = c?.api?.paintOwner ?? c?.runtime?.paintOwner ?? c?.ports?.paintOwner ?? null;
  return typeof raw === 'function' ? raw() : raw;
}

/** @param {any} c */
export function paintBusy(c) {
  if (typeof c?.api?.paintOwnerBusy === 'function') return c.api.paintOwnerBusy() === true;
  return paintOwnerOf(c)?.busy?.() === true;
}

/** @param {any} c */
export function quickSaveOwnsInput(c) {
  return c?.api?.quickSaveOwnsInput?.() === true;
}

/** @param {any} c */
export function terminalOwnsCanvas(c) {
  return c?.api?.terminalOwnsCanvas?.() === true;
}

/** @param {any} c */
export function hasTypedTerminalPending(c) {
  return c?.api?.hasTypedTerminalPending?.() === true;
}

/** @param {any} c */
export function pack1InputLive(c) {
  const live = c?.api?.pack1InputLive;
  return typeof live === 'function' ? live() === true : true;
}

/**
 * Monotonic host clock used by accepted DOWN stamps (ROP1-B123).
 * @param {any} c
 * @returns {number}
 */
export function monotonicNow(c) {
  const clock = c?.api?.gameTouchClock ?? c?.runtime?.gameTouchClock ?? c?.ports?.gameTouchClock;
  if (typeof clock === 'function') {
    try {
      const value = Number(clock());
      if (Number.isFinite(value)) return value;
    } catch {
      /* expected: a detached clock falls back to the shared perf seam */
    }
  }
  try {
    return rop1PerfNow(c);
  } catch {
    /* expected: a detached clock seam may reject a probe */
    return rop1WallNow(c);
  }
}

/**
 * Direction-hold clock: patched reads the monotonic clock; strict-original
 * reads the APK's `ftime` wall clock.
 * @param {any} c
 * @returns {() => number}
 */
export function directionClock(c) {
  if (rop1PatchEnabled(c, 'ROP1-B123')) {
    rop1FirePatch(c, 'ROP1-B123', 'GameFrame_KeyProcess.directionClock', { clock: 'monotonic' });
    return () => Math.trunc(monotonicNow(c));
  }
  return () => rop1WallNow(c);
}

/**
 * Key-up stamp: patched reads the same monotonic clock as its DOWN stamps;
 * strict-original reads `ftime` wall time.
 * @param {any} c
 * @returns {() => number}
 */
export function releaseClock(c) {
  if (rop1PatchEnabled(c, 'ROP1-B123')) {
    rop1FirePatch(c, 'ROP1-B123', 'GameFrame_KeyReleased.clock', { clock: 'monotonic' });
    return () => Math.trunc(monotonicNow(c));
  }
  return () => rop1WallNow(c);
}

/** @param {any} c */
export function syncChromeLane(c) {
  callLane(c, 'syncChrome');
}

/**
 * @param {any} c
 * @param {number} token
 */
export function renderGameLane(c, token) {
  callLane(c, 'renderGame', token);
}

/**
 * @param {any} c
 * @param {number} token
 */
export function consumeEntryEffectsLane(c, token) {
  callLane(c, 'consumeEntryEffects', token);
}

/**
 * @param {any} c
 * @param {any} snap
 */
export function syncPlacedBankLane(c, snap) {
  callLane(c, 'syncPlacedBank', snap);
}

/**
 * @param {any} c
 * @param {any} key
 * @param {number} token
 */
export function ensureTrackLane(c, key, token) {
  if (typeof key === 'undefined') return;
  callLane(c, 'ensureTrack', key, token);
}

/** @param {any} c */
export function clearPendingReservations(c) {
  const menu = menuOf(c);
  if (menu && menu.pendingNativeMenuOpen) menu.pendingNativeMenuOpen = null;
  const quicksave = quicksaveOf(c);
  if (quicksave && quicksave.pendingNativeQuickSave) quicksave.pendingNativeQuickSave = null;
}

/**
 * Queue one room key with the B88 native/patched slot rule. Patched replaces
 * the stored key; strict-original keeps the first stored key.
 * @param {any} c
 * @param {any} input
 * @param {any} key
 * @param {string} site
 * @returns {boolean}
 */
export function queueRoomKeyWithPatch(c, input, key, site) {
  const patched = rop1PatchEnabled(c, 'ROP1-B88');
  const replaced = input.key !== null;
  if (!patched && replaced) return false;
  if (!input.queueKey(key)) return false;
  if (patched && replaced) rop1FirePatch(c, 'ROP1-B88', site, { kind: key.kind });
  return true;
}

// -------------------------- exported point seams -------------------------
