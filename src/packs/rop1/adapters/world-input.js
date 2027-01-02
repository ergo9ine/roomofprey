// @ts-check
/**
 * Pack-1 (`검은방`) host world-input lane.
 *
 * Wave 4 Option A Stage 4B-2a extraction of `src/app.js` L18241-18956 and
 * L19129-19324: the room input owner (`advanceInput` / `confirmAt`), the
 * native cursor owner + Render/Process pipeline (`currentNativeCursorOwner`,
 * `queueNativeWorldPoint`, `consumeNativeWorldPoint`,
 * `processNativeCursorInput`, `syncNativeCursorMovementMode`), the room
 * key-release translator (`releaseNativeRoomKey`), the cursor paint receipt
 * and its completion (`nativeCursorPaintReceipt`,
 * `finishNativeCursorPaint`), and the exported pointer/zone helpers
 * (`eventLogicalPoint`, `eventZoneTapDecision`, `skipEntryAllows`,
 * `shouldPauseTimerOnConfirm`, `eventWorldPoint`).
 *
 * State lives on `c.state.input`, `c.state.session`, `c.state.screen`,
 * `c.state.menu`, `c.state.quicksave`, `c.state.minigame`,
 * `c.state.assets` and `c.state.chrome` (see `./state.js`). Cross-lane work is
 * reached dynamically through `c.api.<fn>(...)` so a partially installed lane
 * set stays inert instead of throwing.
 *
 * PatchPolicy gates at extraction time:
 * - `ROP1-B06` / `ROP1-B14` / `ROP1-B69` / `ROP1-B88` / `ROP1-B89` /
 *   `ROP1-B90` / `ROP1-B92` / `ROP1-B93` / `ROP1-B123` / `ROP1-B231` /
 *   `ROP1-B340` and the shared minigame latch `ROP1-B256`.
 * - The right-softkey zone patch family (`ROP1-B139` / `ROP1-B145` /
 *   `ROP1-B259`) is resolved here for event taps, matching the choice owner's
 *   policy-aware zones. `ROP1-B137`'s save-completion hold is executed here
 *   from the caller's policy-gated flag (the options/save lane owns the gate).
 * Default `'patched'` mode behaves exactly like `src/app.js`;
 * `'strict-original'` runs the native ARM32 branch and emits zero
 * `patchFired` events.
 */

import { getActiveGamePack } from '../../../game/active-pack.js';
import {
  eligibleRoomEdge,
  hitTest,
  inspectAt,
  isRoomIdle,
  movePlayerCursor,
  NativeCursorInput,
  resolveSceneLayout,
  tryRoomEdge,
  useTransferredItemOn,
} from '../application/player-actions.js';
import {
  CHOICE_SOFTKEY_ZONE,
  CHOICE_SOFTKEY_ZONE_NO_BUTTON,
  SKIP_SOFTKEY_ZONE,
  SKIP_SOFTKEY_ZONE_NO_BUTTON,
} from '../domain/native-choice-state.js';
import { describeCursor } from '../presentation/render/native-cursor.js';
import { hitTestHudBottom } from '../../../platform/classic/native-hud.js';
import { dialogueLayout } from '../../../platform/classic/scene.js';
import { screenToWorld, viewportGeometry } from '../../../platform/classic/viewport.js';
import {
  LEFT_SOFTKEY_ZONE,
  clampTouchToFrame,
  createRop1HostState,
  isLeftSoftkeyPoint,
  isPrimaryPointerButton,
  registerRop1LaneApi,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1WallNow,
} from './state.js';
import { dialogueKeyOf, flatPageItems } from './dialogue-reveal.js';

export {
  LEFT_SOFTKEY_ZONE,
  clampTouchToFrame,
  isLeftSoftkeyPoint,
  isPrimaryPointerButton,
};

// ------------------------------- constants -------------------------------

/** Native `MainFrame_checkPointSoftKey2` 0x4db78 skip zone (inclusive). */
const NATIVE_SKIP_SOFTKEY_ZONE = Object.freeze({ x0: 198, x1: 238, y0: 383, y1: 398 });
/** Native `MainFrame_checkPointSoftKey2` phase-9 MENU zone (inclusive). */
const NATIVE_CHOICE_SOFTKEY_ZONE = Object.freeze({ x0: 198, x1: 238, y0: 383, y1: 398 });
/** Pack-1 strict-upper-bound phase-9 MENU zone (Approved ROP1-B145). */
const STRICT_CHOICE_SOFTKEY_ZONE = Object.freeze({ x0: 198, x1: 237, y0: 383, y1: 397 });

/** Native action name -> `GameFrame_KeyReleased` raw key (0x3d048 family). */
const RELEASE_ACTION_NATIVE_KEY = Object.freeze(Object.assign(Object.create(null), {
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
const KEY_KIND_NATIVE_KEY = Object.freeze(Object.assign(Object.create(null), {
  reset: 49,
  cycle: 51,
  hash: 35,
  quicksave: 48,
}));

/** Physical `event.code` candidates for one native room key-up. */
const CODE_RELEASE_CANDIDATES = Object.freeze(Object.assign(Object.create(null), {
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
const KEY_RELEASE_CANDIDATES = Object.freeze(Object.assign(Object.create(null), {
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
const DIGIT_RELEASE_KEY = Object.freeze(Object.assign(Object.create(null), {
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
const ROOM_DROPPED_KEY_KINDS = new Set(['menu', 'quicksave', 'reset', 'cycle']);

/** Direction keys released by action name or raw native key (B06). */
const RELEASED_DIRECTION_BY_ACTION = Object.freeze(Object.assign(Object.create(null), {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
}));
const RELEASED_DIRECTION_BY_RAW_KEY = Object.freeze(Object.assign(Object.create(null), {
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
const WAIT_NOTICE_TEXT = Object.freeze(Object.assign(Object.create(null), {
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
function lanePolicyContext(source) {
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
function lanePatchEnabled(source, id) {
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
function laneFirePatch(source, id, site, detail = null, visual = false) {
  return rop1FirePatch(lanePolicyContext(source), id, site, detail, visual);
}

// ----------------------------- state helpers -----------------------------

/** @param {any} c */
function stateOf(c) {
  return c?.state ?? null;
}

/** @param {any} c */
function screenOf(c) {
  return stateOf(c)?.screen ?? null;
}

/** @param {any} c */
function sessionOf(c) {
  return stateOf(c)?.session?.session ?? null;
}

/** @param {any} c */
function requestOf(c) {
  return stateOf(c)?.session?.request ?? 0;
}

/** @param {any} c */
function menuOf(c) {
  return stateOf(c)?.menu ?? null;
}

/** @param {any} c */
function quicksaveOf(c) {
  return stateOf(c)?.quicksave ?? null;
}

/** @param {any} c */
function assetsOf(c) {
  return stateOf(c)?.assets ?? null;
}

/** @param {any} c */
function minigameOf(c) {
  return stateOf(c)?.minigame ?? null;
}

/** @param {any} c */
function chromeOf(c) {
  return stateOf(c)?.chrome ?? null;
}

/**
 * Active Pack id in host order: boot/runtime pack, live session pack, the
 * explicit state field, then the process-wide registry default.
 * @param {any} source
 * @returns {number}
 */
function lanePackId(source) {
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
function gateCurrent(c, token) {
  return c?.gate?.isCurrent?.(token) === true;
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

/**
 * A point is inside one native axis window. `strictUpper` is Pack 1's
 * exclusive upper bound; the APK accepts `show + size` inclusively.
 * @param {number} value
 * @param {number} show
 * @param {number} size
 * @param {boolean} strictUpper
 * @returns {boolean}
 */
function tapInsideAxis(value, show, size, strictUpper) {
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
function tapUsesItem(armedSlot, useArmed) {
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
function callLane(c, name, ...args) {
  const fn = c?.api?.[name];
  return typeof fn === 'function' ? fn(...args) : undefined;
}

/**
 * @param {any} c
 * @param {string} message
 * @returns {void}
 */
function notifyVia(c, message) {
  const notify = c?.api?.notify ?? c?.api?.showNotice;
  if (typeof notify === 'function') notify.call(c.api, message);
}

/**
 * Resolve a shared host handle from the lane API, runtime, or ports.
 * @param {any} c
 * @param {string} key
 * @returns {any}
 */
function hostHandleOf(c, key) {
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
function nativeMenuOf(c) {
  return hostHandleOf(c, 'nativeMenu');
}

/** @param {any} c */
function nativeMenuIsOpen(c) {
  const direct = c?.api?.nativeMenuIsOpen;
  if (typeof direct === 'function') return direct() === true;
  return nativeMenuOf(c)?.isOpen?.() === true;
}

/** @param {any} c */
function nativeMenuSnapshot(c) {
  const direct = c?.api?.nativeMenuSnapshot;
  if (typeof direct === 'function') return direct();
  return nativeMenuOf(c)?.snapshot?.() ?? null;
}

/** @param {any} c */
function minimapIsOpen(c) {
  const direct = c?.api?.minimapIsOpen;
  if (typeof direct === 'function') return direct() === true;
  return hostHandleOf(c, 'minimapController')?.isOpen?.() === true;
}

/** @param {any} c */
function paintOwnerOf(c) {
  const raw = c?.api?.paintOwner ?? c?.runtime?.paintOwner ?? c?.ports?.paintOwner ?? null;
  return typeof raw === 'function' ? raw() : raw;
}

/** @param {any} c */
function paintBusy(c) {
  if (typeof c?.api?.paintOwnerBusy === 'function') return c.api.paintOwnerBusy() === true;
  return paintOwnerOf(c)?.busy?.() === true;
}

/** @param {any} c */
function quickSaveOwnsInput(c) {
  return c?.api?.quickSaveOwnsInput?.() === true;
}

/** @param {any} c */
function terminalOwnsCanvas(c) {
  return c?.api?.terminalOwnsCanvas?.() === true;
}

/** @param {any} c */
function hasTypedTerminalPending(c) {
  return c?.api?.hasTypedTerminalPending?.() === true;
}

/** @param {any} c */
function pack1InputLive(c) {
  const live = c?.api?.pack1InputLive;
  return typeof live === 'function' ? live() === true : true;
}

/**
 * Monotonic host clock used by accepted DOWN stamps (ROP1-B123).
 * @param {any} c
 * @returns {number}
 */
function monotonicNow(c) {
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
function directionClock(c) {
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
function releaseClock(c) {
  if (rop1PatchEnabled(c, 'ROP1-B123')) {
    rop1FirePatch(c, 'ROP1-B123', 'GameFrame_KeyReleased.clock', { clock: 'monotonic' });
    return () => Math.trunc(monotonicNow(c));
  }
  return () => rop1WallNow(c);
}

/** @param {any} c */
function syncChromeLane(c) {
  callLane(c, 'syncChrome');
}

/**
 * @param {any} c
 * @param {number} token
 */
function renderGameLane(c, token) {
  callLane(c, 'renderGame', token);
}

/**
 * @param {any} c
 * @param {number} token
 */
function consumeEntryEffectsLane(c, token) {
  callLane(c, 'consumeEntryEffects', token);
}

/**
 * @param {any} c
 * @param {any} snap
 */
function syncPlacedBankLane(c, snap) {
  callLane(c, 'syncPlacedBank', snap);
}

/**
 * @param {any} c
 * @param {any} key
 * @param {number} token
 */
function ensureTrackLane(c, key, token) {
  if (typeof key === 'undefined') return;
  callLane(c, 'ensureTrack', key, token);
}

/** @param {any} c */
function clearPendingReservations(c) {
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
function queueRoomKeyWithPatch(c, input, key, site) {
  const patched = rop1PatchEnabled(c, 'ROP1-B88');
  const replaced = input.key !== null;
  if (!patched && replaced) return false;
  if (!input.queueKey(key)) return false;
  if (patched && replaced) rop1FirePatch(c, 'ROP1-B88', site, { kind: key.kind });
  return true;
}

// -------------------------- exported point seams -------------------------

/**
 * Guest-point short circuit: packs 1/2 share the DOWN-time pair, pack 3 has
 * its own. Returns null when the event carries no guest point.
 * @param {any} event
 * @param {number} packId
 * @returns {any}
 */
function guestLogicalPoint(event, packId) {
  if ((packId === 1 || packId === 2) && (event.rop1GuestPoint || event.rop2GuestPoint)) {
    return event.rop1GuestPoint ?? event.rop2GuestPoint;
  }
  if (packId === 3 && event.rop3GuestPoint) return event.rop3GuestPoint;
  return null;
}

/**
 * Resolve the owner document from the host context, then the page global.
 * @param {any} c
 * @returns {any}
 */
function docOf(c) {
  return c?.doc ?? c?.document ?? c?.runtime?.document
    ?? (typeof document !== 'undefined' ? document : null);
}

/** @param {any} c */
function laneCanvas(c) {
  const known = c?.dom?.canvas ?? c?.state?.dom?.canvas;
  if (known) return known;
  return docOf(c)?.getElementById?.('game') ?? null;
}

/**
 * The surface a pointer event projects through. A live pack-1 minigame owns
 * the presentation canvas while it is mounted.
 * @param {any} source
 * @param {any} event
 * @param {number} packId
 * @param {any} canvas
 * @returns {any}
 */
function pointerSurface(source, event, packId, canvas) {
  const mg = minigameOf(source)?.mg ?? null;
  if (packId === 1 && event.type === 'pointerdown' && mg) {
    return mg?.view?.currentCanvas?.() ?? canvas;
  }
  return canvas;
}

/**
 * Display-adapter projection (DEX0x3c9d0 down-time integers). Returns
 * `undefined` when no adapter is installed so the rect fallback can run.
 * @param {any} event
 * @param {number} packId
 * @param {any} surface
 * @param {any} canvas
 * @returns {any}
 */
function projectDisplayPoint(event, packId, surface, canvas) {
  if (packId === 1) return projectPack12DisplayPoint(event, 1, surface, canvas);
  if (packId === 2) return projectPack12DisplayPoint(event, 2, surface, canvas);
  if (packId === 3) return projectPack3DisplayPoint(event, surface, canvas);
  return undefined;
}

/**
 * Packs 1/2 share the fixed-render display adapter and the DOWN-time guest
 * point property.
 * @param {any} event
 * @param {number} packId
 * @param {any} surface
 * @param {any} canvas
 * @returns {any}
 */
function projectPack12DisplayPoint(event, packId, surface, canvas) {
  const displayPoint = packId === 1
    ? (surface?.rop1DisplayPoint ?? canvas?.rop1DisplayPoint)
    : (surface?.rop2DisplayPoint ?? surface?.rop1DisplayPoint);
  if (!displayPoint) return undefined;
  const point = displayPoint(event);
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  if (event.type === 'pointerdown' && Object.isExtensible(event)) {
    const prop = packId === 1 ? 'rop1GuestPoint' : 'rop2GuestPoint';
    Object.defineProperty(event, prop, { value: Object.freeze(point) });
  }
  return point;
}

/**
 * Pack 3 keeps its own fixed-render adapter and guest point.
 * @param {any} event
 * @param {any} surface
 * @param {any} canvas
 * @returns {any}
 */
function projectPack3DisplayPoint(event, surface, canvas) {
  const displayPoint = surface?.rop3DisplayPoint ?? canvas?.rop3DisplayPoint;
  if (typeof displayPoint !== 'function') return undefined;
  const point = displayPoint(event);
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  if (event.type === 'pointerdown' && Object.isExtensible(event)) {
    Object.defineProperty(event, 'rop3GuestPoint', { value: Object.freeze({ x: point.x, y: point.y }) });
  }
  return point;
}

/**
 * CSS-rect fallback. Packs 1/2 clamp into the 240x400 GameSurface frame;
 * pack 3 keeps the unclamped floor projection.
 * @param {any} event
 * @param {any} surface
 * @param {number} packId
 * @returns {{ x: number, y: number } | null}
 */
function projectRectPoint(event, surface, packId) {
  if (!surface || typeof surface.getBoundingClientRect !== 'function') return null;
  const rect = surface.getBoundingClientRect();
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
  if (packId === 1 || packId === 2) {
    return {
      x: Math.min(239, Math.max(0, Math.floor(((event.clientX - rect.left) * 240) / rect.width))),
      y: Math.min(399, Math.max(0, Math.floor(((event.clientY - rect.top) * 400) / rect.height))),
    };
  }
  return {
    x: Math.floor(((event.clientX - rect.left) / rect.width) * 240),
    y: Math.floor(((event.clientY - rect.top) / rect.height) * 400),
  };
}

/**
 * Logical 240x400 point from a pointer event (for world transform).
 *
 * Native integer touch space (GameFrame_checkTouchPoint 0x3c700 through
 * MainFrame_isPointInLine 0x4db1c, both ends inclusive): the wrapper
 * (nativeTouchHandleEvent 0x65380) delivers integer points. Pack1's display
 * adapter follows FixedRenderGeometry's float32 operations and truncation.
 * Rect-only hosts retain the logical Canvas fallback. Every hit test and
 * the world cursor consume this same integer point, leaving no fractional
 * dead strips between adjacent zones (e.g. 130 vs 131 for '7' vs '9').
 * @param {any} event
 * @param {any} [source] host context, pack id, or null for the active pack
 * @returns {{ x: number, y: number } | null}
 */
export function eventLogicalPoint(event, source = null) {
  if (!event || typeof event !== 'object') return null;
  const packId = lanePackId(source);
  const guest = guestLogicalPoint(event, packId);
  if (guest) return guest;
  const canvas = laneCanvas(source && typeof source === 'object' ? source : null);
  const surface = pointerSurface(source && typeof source === 'object' ? source : null, event, packId, canvas);
  // DEX onTouchEvent 0x3c992..0x3c9d0 projects before deferred GL input.
  const display = projectDisplayPoint(event, packId, surface, canvas);
  if (display !== undefined) return display;
  return projectRectPoint(event, surface, packId);
}

/**
 * Pack-1 left-softkey zone and point test on the 240x400 logical framebuffer
 * (MainFrame_checkPointSoftKey1 0x4dbcc: x=0, y=H-17, w=40, h=15;
 * MainFrame_isPointInZone 0x4db3c is inclusive in the APK -> x0..40, y383..398,
 * tightened to strict upper bounds x0..39, y383..397 per Approved ROP1-B145).
 * A touch inside dispatches '*' (0x2a), which EventMgr_KeyPressed
 * 0x37994..0x379b0 rejects (returns at 0x37920). Approved ROP1-B92 (S05-16):
 * the port lets that [0,40) x [383,398) tap fall through to OK instead of
 * consuming it. Mirror of isChoiceSoftkeyPoint (right zone) in native-choice-host.js.
 */
// Approved ROP1-B145 (S19-01): the APK's MainFrame_isPointInZone 0x4db3c includes x=40 and y=398 on the 40x15 MAP zone (0,383,40,15); Pack 1 uses strict upper bounds (x0..39, y383..397).

/**
 * Pack-1 left-softkey test. Patched uses the Approved ROP1-B145 strict
 * bounds; strict-original uses the APK's `x0..40`, `y383..398` window.
 * @param {number} x
 * @param {number} y
 * @param {any} source
 * @returns {boolean}
 */
function leftSoftkeyHit(x, y, source) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (lanePatchEnabled(source, 'ROP1-B145')) {
    const hit = isLeftSoftkeyPoint(x, y);
    if (!hit && pointInZone(x, y, {
      x0: LEFT_SOFTKEY_ZONE.x0,
      x1: LEFT_SOFTKEY_ZONE.x1 + 1,
      y0: LEFT_SOFTKEY_ZONE.y0,
      y1: LEFT_SOFTKEY_ZONE.y1 + 1,
    })) {
      laneFirePatch(source, 'ROP1-B145', 'eventZoneTapDecision.leftSoftkey.strictBounds', { x, y });
    }
    return hit;
  }
  return pointInZone(x, y, {
    x0: LEFT_SOFTKEY_ZONE.x0,
    x1: LEFT_SOFTKEY_ZONE.x1 + 1,
    y0: LEFT_SOFTKEY_ZONE.y0,
    y1: LEFT_SOFTKEY_ZONE.y1 + 1,
  });
}

/**
 * Policy-aware right-softkey hit test shared by event taps and the choice
 * owner's zone rules.
 *
 * Approved ROP1-B139 (S10-01): Approved ROP1-B259 (S06-01) now determines these two Pack-1 right-softkey zones: SKIP/popup and phase-9 MENU use x183..239, y383..399; B139's x190 widening no longer applies, and Packs 2-6 retain x198..238, y383..398.
 * Approved ROP1-B259 (S06-01): the APK includes x=238 and y=398 on SKIP (198,383,40,15) but draws its button at x183..239, y385..399; Pack 1 uses the drawn-button zone x183..239, y383..399 while Packs 2-6 keep x198..238, y383..398.
 * S06-01 (round 25): the grown B259 zone applies only while the framed SKIP button is actually painted — the same framed-talk condition planHudForSnapshot uses for textRight === 'skip' (dialogue with mode not 2/3 and not the null-mode faceless centered form; delay/camera/fade/image waits and centred/caption text paint no button). The opcode-20 yieldTo frame counts only when the painter draws 'skip' there (opts.yieldSkipDrawn: pending and not retired; renderGame plans dialogue null otherwise). Without the button the pre-B259 Pack-1 zone (Approved ROP1-B145: x198..237, y383..397) applies and the strip outside it stays ordinary OK.
 * @param {number} x
 * @param {number} y
 * @param {number} packId
 * @param {{ skip?: boolean, buttonDrawn?: boolean }} [options]
 * @param {any} [source]
 * @returns {boolean}
 */
function rightSoftkeyHit(x, y, packId, options = {}, source = null) {
  const skip = options.skip === true;
  const buttonDrawn = options.buttonDrawn !== false;
  const nativeZone = skip ? NATIVE_SKIP_SOFTKEY_ZONE : NATIVE_CHOICE_SOFTKEY_ZONE;
  const nativeHit = pointInZone(x, y, nativeZone);
  if (packId !== 1) return nativeHit;
  if (lanePatchEnabled(source, 'ROP1-B259') && buttonDrawn) {
    const zone = skip ? SKIP_SOFTKEY_ZONE : CHOICE_SOFTKEY_ZONE;
    const hit = pointInZone(x, y, zone);
    if (hit && !nativeHit) {
      laneFirePatch(source, 'ROP1-B259', skip ? 'eventZoneTapDecision.skipSoftkey.grown' : 'eventZoneTapDecision.menuSoftkey.grown', { x, y, buttonDrawn });
    }
    return hit;
  }
  if (lanePatchEnabled(source, 'ROP1-B145')) {
    const zone = skip ? SKIP_SOFTKEY_ZONE_NO_BUTTON : STRICT_CHOICE_SOFTKEY_ZONE;
    const hit = pointInZone(x, y, zone);
    if (!hit && nativeHit) {
      laneFirePatch(source, 'ROP1-B145', skip ? 'eventZoneTapDecision.skipSoftkey.strictBounds' : 'eventZoneTapDecision.menuSoftkey.strictBounds', { x, y });
    }
    return hit;
  }
  if (!skip && lanePatchEnabled(source, 'ROP1-B139')) {
    const hit = pointInZone(x, y, CHOICE_SOFTKEY_ZONE_NO_BUTTON);
    if (hit && !nativeHit) {
      laneFirePatch(source, 'ROP1-B139', 'eventZoneTapDecision.menuSoftkey.leftEdge', { x, y });
    }
    return hit;
  }
  return nativeHit;
}

/**
 * EventMgr owner tap decision (EventMgr_checkTouchPoint 0x35788): while a
 * non-select event owns input, touches route through the softkey zones
 * first — the right zone (MainFrame_checkPointSoftKey2 0x4db78) is SKIP
 * ('#' semantics: popup -> dismiss, otherwise start skip) — and every tap
 * outside it becomes OK (-5 at 0x357e4, handled by the caller).
 * While _bSkipEvent holds every tap is consumed (0x37914..0x37920).
 * Approved ROP1-B92 (S05-16): the APK's left zone
 * (MainFrame_checkPointSoftKey1 0x4dbcc, '*', [0,40) x [383,398) under
 * Approved ROP1-B145) sends 0x2a, which EventMgr_KeyPressed 0x37994..0x379b0 rejects (returns at 0x37920). Approved ROP1-B92 (S05-16):
 * the port lets that [0,40) x [383,398) tap fall through to OK instead of
 * consuming it. Mirror of isChoiceSoftkeyPoint (right zone) in native-choice-host.js.
 * Returns 'consume' | 'dismiss-popup' | 'start-skip' | null (fall through
 * to the ordinary OK path). Pure over inputs for host regressions.
 * opts.yieldSkipDrawn is the caller's painter record for the one-frame
 * opcode-20 yield: true only when the kept choice textbox is pending and
 * not retired (the renderGame plan draws 'skip' exactly then). A retired
 * or non-opcode-20 yield paints no button and keeps the B145 zone.
 * @param {{ x: number, y: number } | null} logical
 * @param {any} snap
 * @param {number | null} [packId]
 * @param {{ yieldSkipDrawn?: boolean }} [opts]
 * @param {any} [source]
 * @returns {string | null}
 */
export function eventZoneTapDecision(logical, snap, packId = 1, opts = {}, source = null) {
  const { yieldSkipDrawn = false } = opts ?? {};
  const policySource = source ?? (packId && typeof packId === 'object' ? packId : null);
  const pack = Number.isInteger(packId) ? packId : lanePackId(policySource);
  if (!logical || !snap || snap.error) return null;
  if (snap.wait === 'select') return null; // the blocking-choice owner above
  if (isRoomIdle(snap)) return null; // the idle softkey-band owner below
  if (snap.skipping === true) return 'consume';
  const buttonDrawn = eventSkipButtonDrawn(snap, yieldSkipDrawn);
  if (pack === 1 && leftSoftkeyHit(logical.x, logical.y, policySource)) {
    // Approved ROP1-B92 (S05-16): patched lets the native ignored 0x2a tap
    // fall through to OK; strict-original keeps EventMgr's swallow.
    if (!lanePatchEnabled(policySource, 'ROP1-B92')) return 'consume';
    laneFirePatch(policySource, 'ROP1-B92', 'eventZoneTapDecision.leftSoftkey.fallThrough', { x: logical.x, y: logical.y });
    return null;
  }
  return eventRightZoneVerdict(logical, snap, /** @type {number} */ (pack), buttonDrawn, policySource);
}

/**
 * S06-01 (round 25): the grown B259 zone applies only while the framed SKIP
 * button is actually painted — the same framed-talk condition
 * planHudForSnapshot uses for textRight === 'skip'. Without the button the
 * pre-B259 Pack-1 zone (Approved ROP1-B145: x198..237, y383..397) applies.
 * @param {any} snap
 * @param {boolean} yieldSkipDrawn
 * @returns {boolean}
 */
function eventSkipButtonDrawn(snap, yieldSkipDrawn) {
  const eventDialogue = snap.dialogue ?? null;
  const framedTalk = eventDialogue !== null && eventDialogue.mode !== 2 && eventDialogue.mode !== 3
    && !(eventDialogue.mode === null && !eventDialogue.face);
  return framedTalk && (snap.wait === 'dialogue' || snap.wait === 'popup'
    || (snap.wait === 'yieldTo' && yieldSkipDrawn === true));
}

/**
 * Right-softkey route: SKIP starts the skip, a popup dismisses, and a closed
 * Pack-1 acquisition descriptor admits SKIP like '#'.
 * @param {{ x: number, y: number }} logical
 * @param {any} snap
 * @param {number} pack
 * @param {boolean} buttonDrawn
 * @param {any} source
 * @returns {string | null}
 */
function eventRightZoneVerdict(logical, snap, pack, buttonDrawn, source) {
  if (!rightSoftkeyHit(logical.x, logical.y, pack, { skip: true, buttonDrawn }, source)) return null;
  if (snap.wait !== 'popup') return 'start-skip';
  // S01-01: closed acquisition descriptor (isNtPopup false) admits SKIP like '#' -> start skip; live descriptor still dismisses.
  if (pack === 1 && snap.popup === null && snap.select === null) return 'start-skip';
  return 'dismiss-popup';
}

/**
 * EventMgr '#' entry predicate (EventMgr_KeyPressed 0x379ac..0x379c4):
 * true while a non-popup EventMgr wait owns input, including a verified
 * final choice phase0. Room idle, active choices, popups
 * (their own ack routes), terminal waits and an already-held skip never
 * enter here. Pure over inputs for host regressions.
 * @param {any} snap
 * @param {any} [choiceState]
 * @param {any} [source]
 * @returns {boolean}
 */
export function skipEntryAllows(snap, choiceState = null, source = null) {
  if (!snap || snap.error) return false;
  if (snap.skipping === true) return false;
  if (isRoomIdle(snap)) return false;
  switch (snap.wait) {
    case 'select':
      // EventMgr_isSelectPopup 0x35554..0x35560 is false at phase0.
      // Require the live controller identity; a missing/stale phase cannot
      // authorize input for an actively closing choice.
      return choiceState != null && snap.select != null && choiceState.id === snap.select.id
        && choiceState.phase === 0 && choiceState.closed === false && choiceState.detached === false;
    case 'popup':
      // EventMgr_KeyPressed 0x379b4 tests isNtPopup: closing the descriptor
      // admits # even before the next tick consumes the acquisition ACK.
      return lanePackId(source) === 1 && snap.popup === null && snap.select === null;
    case 'loader': // Pack1 loader installs MainFrame_NullKey, including SKIP
    case 'minigame':
    case 'gameover':
    case 'credits':
    case 'blocked':
      return false;
    default:
      break;
  }
  return snap.wait !== null && snap.wait !== undefined;
}

/**
 * Gas-timer pause predicate (Cursor_doingOkKey 0x309e4 -> 0x30a44
 * GameFrame_TimerPause(1)): ROP1 pauses after a real hotspot/item-use hit
 * even when its event condition does not dispatch. Other packs retain the
 * dispatch requirement. Never on an edge, a no-hit, or room-entry auto events.
 * @param {any} result
 * @param {any} hit
 * @param {{ nativeRop1?: boolean }} [options]
 * @returns {boolean}
 */
export function shouldPauseTimerOnConfirm(result, hit, { nativeRop1 = false } = {}) {
  if (!result || (result.dispatched === false && !nativeRop1)) return false;
  return hit !== null && hit !== undefined;
}

/**
 * World-space point from a pointer event using the last painted geometry.
 * @param {any} event
 * @param {any} [source]
 * @returns {{ x: number, y: number } | null}
 */
export function eventWorldPoint(event, source = null) {
  const geometry = source?.state?.screen?.lastGeometry
    ?? source?.screen?.lastGeometry
    ?? source?.lastGeometry
    ?? (source && typeof source === 'object' && !source.state ? source : null);
  if (!geometry) return null;
  const logical = eventLogicalPoint(event, source);
  if (!logical) return null;
  return screenToWorld(logical.x, logical.y, geometry);
}

// --------------------------- cursor ownership ----------------------------

/**
 * Room input is transient, and cannot survive replacement/load/request changes.
 * @param {any} c
 * @param {boolean} [create]
 * @returns {any}
 */
function currentNativeCursorOwner(c, create = false) {
  const inputState = stateOf(c)?.input;
  if (!inputState) return null;
  const live = sessionOf(c);
  let owner = inputState.nativeCursorOwner;
  if (owner && (owner.session !== live || owner.request !== requestOf(c)
    || owner.mapId !== live?.snapshot?.().mapId || live?.nativeCursorInput !== owner.input)) {
    if (owner.session?.nativeCursorInput === owner.input) owner.session.nativeCursorInput = null;
    inputState.nativeCursorOwner = null;
    owner = null;
  }
  if (!owner && create && live?.gamePack?.id === 1) {
    const input = live.nativeCursorInput ?? new NativeCursorInput(live.nativeDirectionKeys);
    live.nativeCursorInput = input;
    owner = { session: live, request: requestOf(c), mapId: live.snapshot().mapId, input };
    inputState.nativeCursorOwner = owner;
  }
  return owner;
}

/**
 * @param {any} c
 * @param {{ x: number, y: number }} point
 * @returns {boolean}
 */
function queueNativeWorldPoint(c, point) {
  const state = stateOf(c);
  const live = sessionOf(c);
  if (!state || !live || live.gamePack?.id !== 1 || !gateCurrent(c, requestOf(c))
    || state.session.paused || state.session.halt || minigameOf(c)?.mg
    || nativeMenuIsOpen(c) || quickSaveOwnsInput(c)
    || !isRoomIdle(live.snapshot())) return false;
  return currentNativeCursorOwner(c, true).input.queuePoint(point);
}

/**
 * GameFrame_Render consumes Y before X; a rejected X does not undo Y.
 * @param {any} c
 * @returns {void}
 */
function consumeNativeWorldPoint(c) {
  const live = sessionOf(c);
  const owner = currentNativeCursorOwner(c);
  if (!stateOf(c) || !live || !owner || nativeMenuIsOpen(c)) return;
  const point = owner.input.takePoint();
  if (!point || !isRoomIdle(live.snapshot())) return;
  // GameFrame_checkTouchPoint 0x3c700 interprets every HUD key here,
  // after Process. The resulting key belongs to the following Process.
  // Approved ROP1-B145 (S19-01): the APK's MainFrame_isPointInLine 0x4db1c
  // includes y=400 and each zone's x0+len edge; Pack 1 uses strict upper
  // bounds (y380..399, x < x0 + len).
  /** @type {any} */
  const hud = hitTestHudBottom(point.x, point.y);
  if (hud) {
    if (!hud.consumed) callLane(c, 'dispatchHudAction', hud.action);
    return;
  }
  if (owner.input.confirmation) return;
  applyNativeWorldPoint(c, live, owner, point);
}

/**
 * Bounds/move/OK half of the Render point consume.
 * @param {any} c
 * @param {any} live
 * @param {any} owner
 * @param {{ x: number, y: number }} point
 * @returns {void}
 */
function applyNativeWorldPoint(c, live, owner, point) {
  const state = stateOf(c);
  let snap = live.snapshot();
  const dims = assetsOf(c)?.imageDimensions?.[state.assets.maps.get(snap.mapId)?.imageId];
  if (!dims) return;
  let geometry = viewportGeometry(dims.w, dims.h, snap.camera.x, snap.camera.y);
  const showY = geometry.originY + geometry.camY;
  let showX = geometry.originX + geometry.camX;
  // Approved ROP1-B89 (S05-06, round 8): the APK moves Y before testing X
  // (GameFrame_checkTouchPoint 0x3c844 then 0x3c854); the port rejects the
  // tap when either axis is outside, before either move.
  // Approved ROP1-B93 (S05-17, round 8): Cursor_forTouchMoveX 0x31b70/0x31b88
  // and Cursor_forTouchMoveY 0x310d0/0x310e8 accept the upper edge one pixel
  // past the picture (bgt); the port uses the exclusive bound the visible map
  // has.
  const patchB89 = rop1PatchEnabled(c, 'ROP1-B89');
  const patchB93 = rop1PatchEnabled(c, 'ROP1-B93');
  if (patchB93 && (point.y === showY + geometry.displayedH || point.x === showX + geometry.displayedW)) {
    rop1FirePatch(c, 'ROP1-B93', 'consumeNativeWorldPoint.exclusiveUpperBound', { x: point.x, y: point.y });
  }
  let yInside = tapInsideAxis(point.y, showY, geometry.displayedH, patchB93);
  let xInside = tapInsideAxis(point.x, showX, geometry.displayedW, patchB93);
  if (patchB89) {
    if (yInside && !xInside) rop1FirePatch(c, 'ROP1-B89', 'consumeNativeWorldPoint.axisOrder', { x: point.x, y: point.y });
    if (!yInside || !xInside) return;
  } else if (!yInside) {
    return;
  }
  live.touchMoveTo(snap.cursor.x, point.y - geometry.originY, { axis: 'y' });
  snap = live.snapshot();
  geometry = viewportGeometry(dims.w, dims.h, snap.camera.x, snap.camera.y);
  showX = geometry.originX + geometry.camX;
  yInside = tapInsideAxis(point.y, showY, geometry.displayedH, patchB93);
  xInside = tapInsideAxis(point.x, showX, geometry.displayedW, patchB93);
  if (!yInside || !xInside) return;
  live.touchMoveTo(point.x - geometry.originX, snap.cursor.y, { axis: 'x' });
  // currentKeyPressed(-5) only reserves the next Process, never this Render.
  // Approved ROP1-B88 (S05-01, round 8): the APK keeps the first stored key
  // (GameFrame_KeyPressed 0x3dc70..0x3dc80); this OK replaces it.
  if (queueRoomKeyWithPatch(c, owner.input, { kind: 'ok' }, 'consumeNativeWorldPoint.okKey')) {
    if (live.nativeCursorInput?.key?.kind !== 'menu') {
      const menu = menuOf(c);
      if (menu) menu.pendingNativeMenuOpen = null;
    }
    if (live.nativeCursorInput?.key?.kind !== 'quicksave') {
      const quicksave = quicksaveOf(c);
      if (quicksave) quicksave.pendingNativeQuickSave = null;
    }
  }
  state.session.lastSnap = live.snapshot();
}

// ------------------------------ key input --------------------------------

/**
 * @param {any} c
 * @param {any} owner
 * @param {any} snap
 * @returns {void}
 */
function processDirectionKey(c, owner, snap) {
  const live = sessionOf(c);
  const input = owner.input;
  const key = input.key;
  if (input.confirmation?.motion === 0) input.confirmation = null;
  if (input.confirmation || snap.cursor.visible === false) {
    input.finishDirectionProcess();
    return;
  }
  const beforeMode = syncNativeCursorMovementMode(c);
  const releasingAfterMove = input.pendingRelease;
  // Approved ROP1-B123 (S18-03): the APK's 500ms/199ms tests read ftime wall time and a negative correction shortens them; the port reads the same monotonic clock as its accepted DOWN stamps.
  // Only the queued key's explicit PC Shift+Arrow intent is forwarded;
  // the legacy `fast` flag on the key is not reinterpreted here.
  const move = input.directionMove(directionClock(c), { pcShiftFast: key.pcShiftFast === true });
  if (!move) return;
  if (move.step === 0) {
    input.finishDirectionProcess();
    return;
  }
  // Acceleration installs motion2 before collision/foot processing;
  // double-tap installs motion3 after that processing.
  if (move.beforeMotion) input.setMovement(move.beforeMotion, move.direction, beforeMode);
  // Approved ROP1-B14 (S05-01): APK restores saved motion using preceding
  // direction; port records new direction before cursor movement.
  const patchB14 = rop1PatchEnabled(c, 'ROP1-B14');
  if (patchB14) {
    input.lastDirection = move.direction;
    rop1FirePatch(c, 'ROP1-B14', 'processNativeCursorInput.directionOrder', { direction: move.direction });
  }
  movePlayerCursor(live, snap, key.dx, key.dy, { nativeKeyStep: move.step });
  const afterMode = syncNativeCursorMovementMode(c);
  if (move.afterMotion) input.setMovement(move.afterMotion, move.direction, afterMode);
  if (releasingAfterMove && rop1PatchEnabled(c, 'ROP1-B90')) {
    // Approved ROP1-B90 (S05-12, round 8): GameFrame_KeyReleased
    // 0x3cff8/0x3d034 clears motion 2 when the latched key-up takes effect
    // after this move.
    if (input.movement?.motion === 2) input.movement = null;
    if (input.beforeFootMovement?.motion === 2) input.beforeFootMovement = null;
    rop1FirePatch(c, 'ROP1-B90', 'processNativeCursorInput.releaseAfterMove', { step: move.step });
  }
  if (!patchB14) input.lastDirection = move.direction;
  stateOf(c).session.lastSnap = live.snapshot();
  // The native KeyProcess tail consumes a timestamp-zero pulse even if
  // Cursor_MoveAndCheck refused hidden/unfinished-OK movement. Camera
  // and temporary input owners returned before reaching this tail.
  input.finishDirectionProcess();
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {any} snap
 * @returns {void}
 */
function processCommandKey(c, owner, snap) {
  const live = sessionOf(c);
  const state = stateOf(c);
  const input = owner.input;
  const key = input.key;
  input.takeKey();
  if (!key) return;
  if (key.kind === 'reset') {
    callLane(c, 'resetActorAction', true);
    return;
  }
  if (key.kind === 'cycle') {
    callLane(c, 'cycleItemAction', true);
    return;
  }
  if (key.kind !== 'ok' || input.confirmation) return;
  const plan = describeCursor(snap, {
    layout: /** @type {any} */ (resolveSceneLayout(state.assets.maps.get(snap.mapId), snap)),
    spriteDefs: state.assets.sprites,
  });
  if (!plan || plan.mode === 'hidden') return;
  const count = plan.mode === 'item' ? 1 : state.assets.sprites.get(plan.sprite)?.parsed.sequences[1]?.frameCount;
  input.pressOk(plan.mode, count);
  state.session.lastSnap = live.snapshot();
}

/**
 * KeyProcess starts motion; camera processing and the ordinary timer stay live.
 * @param {any} c
 * @returns {boolean} true when a queued cursor key was handed to room
 *   direction/command processing in this call — the only deliveries that
 *   can open an event and change room-BGM eligibility. Menu-owned,
 *   event-owned, camera-gated, and key-less calls return false.
 */
function processNativeCursorInput(c) {
  const owner = currentNativeCursorOwner(c);
  if (!owner || nativeMenuIsOpen(c)) return false;
  const live = sessionOf(c);
  if (!live) return false;
  const snap = live.snapshot();
  if (!isRoomIdle(snap)) {
    // EventMgr temporarily replaces the callbacks, not GameFrame's key
    // history. The real map loader resets it, including same-map reloads.
    return false;
  }
  if (snap.cursorCameraTarget != null) {
    // S15-03/S05-01: a camera-gated Process has seen the stored key; a
    // latched key-up and its menu/quicksave reservation drop here (B90).
    if (owner.input.noteCameraGateProcess()) {
      if (rop1PatchEnabled(c, 'ROP1-B90')) {
        clearPendingReservations(c);
        rop1FirePatch(c, 'ROP1-B90', 'processNativeCursorInput.cameraGateRelease', null);
      }
    }
    return false;
  }
  if (!owner.input.key) return false;
  if (owner.input.key.kind === 'direction') {
    processDirectionKey(c, owner, snap);
    return true;
  }
  processCommandKey(c, owner, snap);
  return true;
}

/**
 * @param {any} c
 * @returns {string | null}
 */
function syncNativeCursorMovementMode(c) {
  const live = sessionOf(c);
  let owner = currentNativeCursorOwner(c);
  if (!owner && live?.nativeCursorInput && live?.gamePack?.id === 1) {
    owner = currentNativeCursorOwner(c, true);
  }
  if (!owner || !live) return null;
  const snap = live.snapshot();
  const mapRecord = live.mapsById?.get?.(snap.mapId) ?? assetsOf(c)?.maps?.get?.(snap.mapId);
  const mode = describeCursor(snap, {
    layout: /** @type {any} */ (resolveSceneLayout(mapRecord, snap)),
  })?.mode ?? 'hidden';
  // A saved contact is already the result of the real movement/CheckObject.
  // Painting must not run setBeforeCursor again after a direct type write.
  if (!owner.input.contact) owner.input.syncMovementMode(mode);
  return mode;
}

// ---------------------------- room key release ---------------------------

/**
 * @param {any} input
 * @returns {number | null}
 */
function heldRawForRoomRelease(input) {
  if (!input) return null;
  if (input.directionKeys?.currentRawKey !== null && input.directionKeys?.currentRawKey !== undefined) {
    return input.directionKeys.currentRawKey;
  }
  const key = input.key;
  if (!key || typeof key !== 'object') return null;
  if (Number.isInteger(key.nativeKey)) return key.nativeKey;
  if (key.kind === 'direction') {
    if (key.dy < 0) return -1;
    if (key.dy > 0) return -2;
    return key.dx < 0 ? -3 : -4;
  }
  return KEY_KIND_NATIVE_KEY[key.kind] ?? -5;
}

/** @param {string} digit @returns {number[]} */
function digitReleaseCandidates(digit) {
  const plain = DIGIT_RELEASE_KEY[digit];
  if (plain === undefined) return [];
  if (digit === '8') return [plain, 42];
  if (digit === '3') return [plain, 35];
  return [plain];
}

/** @param {string} key @returns {number[]} */
function keyReleaseCandidates(key) {
  if (/^[0-9]$/.test(key)) return digitReleaseCandidates(key);
  return KEY_RELEASE_CANDIDATES[key] ?? [];
}

/**
 * Every native code the physical key of this key-up can have stored.
 * @param {string} key
 * @param {string} code
 * @returns {number[]}
 */
function roomReleaseCandidates(key, code) {
  const candidates = [];
  const codeDigit = /^(?:Digit|Numpad)([0-9])$/.exec(code);
  if (codeDigit) candidates.push(...digitReleaseCandidates(codeDigit[1]));
  else if (CODE_RELEASE_CANDIDATES[code]) candidates.push(...CODE_RELEASE_CANDIDATES[code]);
  candidates.push(...keyReleaseCandidates(key));
  return [...new Set(candidates)];
}

/**
 * @param {any} c
 * @param {any} ev
 * @returns {number | null}
 */
function nativeKeyForRoomRelease(c, ev) {
  const key = typeof ev.key === 'string' ? ev.key : '';
  const code = typeof ev.code === 'string' ? ev.code : '';
  const input = sessionOf(c)?.nativeCursorInput;
  const held = input ? heldRawForRoomRelease(input) : null;
  // S05-V01: a key-down records its physical code and character.
  // GameFrame_KeyReleased 0x3cfe4 clears whatever _iKeyCode holds, and the
  // Android UP carries only the toWipiKey result (classes.dex 0x3d634) of the
  // SAME keycode, never a browser character: the key-up belongs to the held
  // key when the physical code matches, whatever the layout does to the
  // character and whatever modifier order the player releases (German
  // Shift+BracketRight reports '*' on DOWN and '+' on UP, both with code
  // BracketRight). A key-up of a different physical key releases nothing,
  // never another held key.
  const stored = input?.key;
  const storedCode = stored && typeof stored === 'object'
    && typeof stored.code === 'string' && stored.code !== '' ? stored.code : null;
  if (storedCode !== null) {
    if (code !== '') return code === storedCode ? held : null;
    const storedKey = typeof stored.keyChar === 'string' && stored.keyChar !== ''
      ? stored.keyChar : null;
    if (storedKey !== null && key !== '') return key === storedKey ? held : null;
    return null;
  }
  // Fallback for a room key queued without a physical event (touch/HUD or an
  // event with no code): each key-up resolves to the native key its key-down
  // stored. One physical key can store two native keys (Shift+8 is the phone
  // '*' 42, plain 8 is UP 50; Shift+3 is '#' 35, plain 3 is cycle 51), so the
  // raw key already in the slot selects among the candidates its own physical
  // key produced. Without that match the plain mapping wins (S22-K01: an 8 UP
  // reported as '*' still ends the UP hold), and a key-up outside the phone map
  // clears nothing.
  const candidates = roomReleaseCandidates(key, code);
  if (candidates.length === 0) return null;
  if (held !== null && candidates.includes(held)) return held;
  return candidates[0];
}

/**
 * Raw native key released by this key-up: a physical event wins, then a
 * numeric event, then the host action name.
 * @param {any} c
 * @param {string} action
 * @param {any} event
 * @returns {number | null | undefined}
 */
function rawKeyForRoomRelease(c, action, event) {
  if (event && typeof event === 'object') return nativeKeyForRoomRelease(c, event);
  if (typeof event === 'number') return event;
  if (action === undefined) return undefined;
  return RELEASE_ACTION_NATIVE_KEY[action] ?? null;
}

/**
 * Direction a native key-up ends while an event wait owns input (B06).
 * @param {string} action
 * @param {number | null | undefined} rawKey
 * @returns {[number, number] | null}
 */
function releasedDirectionFor(action, rawKey) {
  if (rawKey === null) return null;
  const byAction = RELEASED_DIRECTION_BY_ACTION[action];
  if (byAction) return byAction;
  if (rawKey === undefined || rawKey === null) return null;
  return RELEASED_DIRECTION_BY_RAW_KEY[rawKey] ?? null;
}

/**
 * A direction released while ANY event wait owns input must stop that held
 * movement when the room resumes (Approved ROP1-B06). Strict-original keeps
 * the native EventMgr NullKey hold: the direction survives the event.
 * @param {any} c
 * @param {string} action
 * @param {number | null | undefined} rawKey
 * @returns {void}
 */
function releaseDirectionDuringWait(c, action, rawKey) {
  if (!rop1PatchEnabled(c, 'ROP1-B06')) return;
  const input = sessionOf(c)?.nativeCursorInput;
  if (!input) return;
  const held = input.key;
  const released = releasedDirectionFor(action, rawKey);
  if (held?.kind !== 'direction' || !released
    || held.dx !== released[0] || held.dy !== released[1] || rawKey === null) return;
  // Approved ROP1-B06 (S05-V01, round 18): releasing a direction while ANY
  // event wait owns input (camera/delay/shake/fade/popup/effect as well as
  // dialogue) must stop that held movement when the room resumes. The APK's
  // EventMgr_OnMsgEvent installs MainFrame_NullKey 0x4d978 for key-up, so
  // the hold in _iKeyCode survives until a later key-up reaches
  // GameFrame_KeyReleased 0x3cfe4 (0x3d048 clears any key); the port ends
  // the matching direction now. Keep the active OK motion.
  // Approved ROP1-B06 keeps this drop even for a press no Process saw.
  input.releaseKey(rawKey, { force: true });
  rop1FirePatch(c, 'ROP1-B06', 'releaseNativeRoomKey.eventWait.direction', { action, rawKey });
}

/**
 * Resolve the live room and the release guards (menu/minimap/screen).
 * @param {any} c
 * @returns {{ live: any, snap: any } | null}
 */
function roomReleaseContext(c) {
  const live = sessionOf(c);
  // Menu/EventMgr normally install NullKey and retain the room's history.
  if (!live || live.gamePack?.id !== 1 || screenOf(c)?.screen !== 'game' || minigameOf(c)?.mg) return null;
  const snap = live.snapshot();
  // S05-03: the menu guard stays for the room notebook, except while the
  // choice-reference notebook (choiceRef) is open over a non-idle event wait,
  // where Approved ROP1-B06 must still drop a released direction.
  const choiceRefOverWait = nativeMenuIsOpen(c)
    && nativeMenuSnapshot(c)?.choiceRef === true
    && !isRoomIdle(snap);
  if (minimapIsOpen(c) || quickSaveOwnsInput(c)) return null;
  if (nativeMenuIsOpen(c) && !choiceRefOverWait) return null;
  return { live, snap };
}

/**
 * Idle-room release: B69 selects the held key, B90 decides the sub-frame
 * latch, and NativeCursorInput performs the native slot clear.
 * @param {any} c
 * @param {any} live
 * @param {number | null | undefined} rawKey
 * @returns {void}
 */
function releaseIdleRoomKey(c, live, rawKey) {
  // Approved ROP1-B69 (S18-05) / ROP1-B88 (S05-01, round 8): the APK stores
  // -9999 on any key-up (GameFrame_KeyReleased 0x3d048/0x3d064); the port
  // clears the slot only when this key-up is the held key.
  const patchB69 = rop1PatchEnabled(c, 'ROP1-B69');
  const releaseRaw = patchB69 ? rawKey : undefined;
  if (patchB69 && rawKey !== undefined) {
    const heldRaw = heldRawForRoomRelease(live.nativeCursorInput);
    rop1FirePatch(c, 'ROP1-B69', 'releaseNativeRoomKey.heldKeyGate', { rawKey, heldRaw });
    if (heldRaw !== null && heldRaw !== rawKey) return;
  }
  const input = live.nativeCursorInput;
  if (!input) return;
  if (!rop1PatchEnabled(c, 'ROP1-B90') && input.key !== null && input.keySeenByProcess !== true) {
    // Strict-original: KeyReleased 0x3cfe4 clears _iKeyCode even when
    // KeyProcess 0x3d784 has not run yet, so the sub-frame press is lost.
    input.releaseKey(undefined, { force: true });
    clearPendingReservations(c);
    return;
  }
  // Approved ROP1-B90 (S05-12, round 8): GameFrame_KeyReleased 0x3cfe4 clears
  // _iKeyCode even when KeyProcess 0x3d784 has not run yet, so a press+release
  // inside one frame is lost. The port latches that unprocessed press (and its
  // menu/quicksave reservation) for the next Process only outside a cursor pan:
  // a camera-gated GameFrame_KeyProcess 0x3d7ac..0x3d7b4 drops the press at the
  // gate, so the reservation never survives the pan (S05-01).
  // Approved ROP1-B123 (S18-03): GameFrame_KeyReleased 0x3cfe4 samples ftime in
  // the APK; the port stamps the monotonic clock so a correction cannot reshape
  // the latched hold.
  const latched = input.releaseKey(releaseRaw, { now: releaseClock(c) }) === true;
  if (latched) {
    if (rop1PatchEnabled(c, 'ROP1-B90')) {
      rop1FirePatch(c, 'ROP1-B90', 'releaseNativeRoomKey.latchedKeyUp', { rawKey: releaseRaw });
    }
    return;
  }
  clearPendingReservations(c);
}

/**
 * @param {any} c
 * @param {string} action
 * @param {any} event
 * @returns {void}
 */
function releaseNativeRoomKey(c, action, event = null) {
  if (lanePackId(c) === 1 && !pack1InputLive(c)) return;
  const context = roomReleaseContext(c);
  if (!context) return;
  const rawKey = rawKeyForRoomRelease(c, action, event);
  if (!isRoomIdle(context.snap)) {
    releaseDirectionDuringWait(c, action, rawKey);
    return;
  }
  if (rawKey === null) {
    // Strict-original: the APK stores -9999 on ANY key-up
    // (GameFrame_KeyReleased 0x3d048/0x3d064), even one outside the phone map.
    if (rop1PatchEnabled(c, 'ROP1-B69')) return;
    releaseIdleRoomKey(c, context.live, undefined);
    return;
  }
  releaseIdleRoomKey(c, context.live, rawKey);
}

// ------------------------------ cursor paint -----------------------------

/**
 * @param {any} c
 * @param {any} owner
 * @returns {{ owner: any, movement: any, nativeKeepJump?: boolean } | null}
 */
function movementReceiptFor(c, owner) {
  const movement = owner.input.movement;
  if (!movement) return null;
  const itemJump = movement.motion === 3 && movement.mode === 'item';
  const patched = rop1PatchEnabled(c, 'ROP1-B340');
  if (patched && itemJump) {
    rop1FirePatch(c, 'ROP1-B340', 'nativeCursorPaintReceipt.itemJump.retire', { sequence: movement.sequence });
  }
  /** @type {{ owner: any, movement: any, nativeKeepJump?: boolean }} */
  const receipt = { owner, movement: { ...movement } };
  // Approved ROP1-B340 (S05-01): the APK never retires the item cursor's motion-3 jump box; the port issues the same 4-paint retirement receipt as the hand so the item hit box stays the icon rect.
  // The strict-original branch re-arms the jump after the host's four-paint
  // retirement so the item hit box stays the native 18x14 box.
  if (!patched && itemJump) receipt.nativeKeepJump = true;
  return receipt;
}

/**
 * Confirmation-frame receipt: the visible bank decides the mode/frame, and
 * the item icon keeps a single frame.
 * @param {any} owner
 * @param {any} sceneState
 * @returns {any}
 */
function confirmationPaintReceipt(owner, sceneState) {
  const isIcon = sceneState.map.cursor?.kind === 'icon';
  const mode = isIcon ? 'item' : (sceneState.map.cursor?.mode ?? owner.input.visualMode ?? owner.input.confirmation.mode);
  const frameCount = isIcon ? 1 : (mode === 'foot' ? 8 : 4);
  const rawFrame = !isIcon && owner.input.bankFrames && mode in owner.input.bankFrames
    ? owner.input.bankFrames[mode]
    : owner.input.confirmation.frame;
  const frame = isIcon ? 0 : ((rawFrame !== undefined && rawFrame >= 0 && rawFrame < frameCount) ? rawFrame : 0);
  return { owner, motion: { ...owner.input.confirmation, mode, frame, frameCount } };
}

/**
 * Foot/examine idle receipt; entering foot through a direct type write also
 * syncs the movement mode exactly once.
 * @param {any} owner
 * @param {any} sceneState
 * @returns {any}
 */
function idlePaintReceipt(owner, sceneState) {
  if (owner.input.visualMode === 'foot' || sceneState.map.cursor.mode === 'foot') {
    if (owner.input.visualMode !== 'foot' && !owner.input.contact) {
      owner.input.syncMovementMode('foot');
    }
    return { owner, idle: { mode: 'foot', motion: 0, sequence: owner.input.sequence } };
  }
  if (owner.input.visualMode === 'examine' || sceneState.map.cursor.mode === 'examine') {
    return { owner, idle: { mode: 'examine', motion: 0, sequence: owner.input.sequence } };
  }
  return null;
}

/**
 * Cursor paint receipt for the scheduled frame.
 * @param {any} c
 * @param {any} sceneState
 * @param {boolean} scheduled
 * @returns {any}
 */
function nativeCursorPaintReceipt(c, sceneState, scheduled) {
  if (!scheduled || !sceneState?.map?.cursor || sceneState.map.covered) return null;
  let owner = currentNativeCursorOwner(c);
  if (!owner && sessionOf(c)?.nativeCursorInput && sessionOf(c)?.gamePack?.id === 1) {
    owner = currentNativeCursorOwner(c, true);
  }
  if (!owner) return null;
  if (owner.input.confirmation && owner.input.confirmation.motion !== 0) {
    return confirmationPaintReceipt(owner, sceneState);
  }
  const movement = movementReceiptFor(c, owner);
  if (movement) return movement;
  return idlePaintReceipt(owner, sceneState);
}

/**
 * B137 hold probe: would the final confirm frame replace the current owner?
 * @param {any} motion
 * @param {any} input
 * @param {any} liveMode
 * @param {any} current
 * @returns {boolean}
 */
function isFinalConfirmFrame(motion, input, liveMode, current) {
  if (motion.mode === 'item') return true;
  const cap = motion.frameCount ?? (liveMode === 'foot' ? 8 : liveMode === 'examine' ? 4 : 1);
  const rawBankFrame = input.bankFrames && liveMode in input.bankFrames
    ? input.bankFrames[liveMode] : current.frame;
  const renderedFrame = (rawBankFrame >= 0 && rawBankFrame < cap) ? rawBankFrame : 0;
  return motion.frame === renderedFrame && renderedFrame + 1 >= cap;
}

/**
 * @param {any} c
 * @param {any} input
 * @param {any} live
 * @returns {{ probeTrigger: number, probeEventId: number }}
 */
function resolveHoldProbe(c, input, live) {
  const contact = input.contact;
  const edge = contact?.edge ?? eligibleRoomEdge(live);
  if (edge !== 0) {
    const session = sessionOf(c);
    const edgeMap = live.edgeMap ?? session?.game?.edgeMap;
    if (Array.isArray(edgeMap)) {
      const rawEdge = edgeMap[edge - 1] ?? -1;
      const signedEdge = rawEdge > 127 ? rawEdge - 256 : rawEdge;
      return { probeTrigger: 255, probeEventId: signedEdge > 0 ? rawEdge : -1 };
    }
    return { probeTrigger: 255, probeEventId: edge > 0 ? edge : -1 };
  }
  const state = stateOf(c);
  const probeHit = contact
    ? contact.hit
    : hitTest({ x: live.cursor.x, y: live.cursor.y }, live, state.assets.maps.get(live.mapId), state.assets.sprites);
  let probeEventId = probeHit !== null && probeHit !== undefined
    ? (contact ? probeHit.eventId & 0xff : probeHit.eventId)
    : -1;
  const session = sessionOf(c);
  if (tapUsesItem(state.menu.armedUseSlot, state.menu.useCursorArmed) && session?.game
    && (!Number.isInteger(session.game.useData?.[0]) || session.game.useData[0] < 0)) {
    probeEventId = -1;
  }
  return { probeTrigger: 1, probeEventId };
}

/**
 * @param {any} c
 * @param {number} probeTrigger
 * @param {number} probeEventId
 * @returns {boolean}
 */
function probeWouldReplaceOwner(c, probeTrigger, probeEventId) {
  if (!Number.isInteger(probeEventId) || probeEventId < 0) return false;
  const session = sessionOf(c);
  if (typeof session?.eventWouldFire !== 'function' || !session.game) return true;
  if (session.error !== null || session.wait !== null
    || (Array.isArray(session.funcQueue) && session.funcQueue.length > 0)) return false;
  const savedGame = session.game;
  const savedEffectsLen = Array.isArray(session.effects) ? session.effects.length : 0;
  const savedError = session.error;
  const savedWait = session.wait;
  try {
    session.game = {
      ...savedGame,
      triggerType: probeTrigger,
      edgeMap: Array.isArray(savedGame.edgeMap) ? [...savedGame.edgeMap] : savedGame.edgeMap,
      doors: Array.isArray(savedGame.doors)
        ? savedGame.doors.map(/** @param {any} door */ (door) => (door ? { ...door } : door))
        : savedGame.doors,
      zones: Array.isArray(savedGame.zones)
        ? savedGame.zones.map(/** @param {any} zone */ (zone) => (zone ? { ...zone } : zone))
        : savedGame.zones,
    };
    return session.eventWouldFire(probeEventId);
  } finally {
    session.game = savedGame;
    if (Array.isArray(session.effects)) session.effects.length = savedEffectsLen;
    session.error = savedError;
    session.wait = savedWait;
  }
}

/**
 * True when the caller's completion-hold request is allowed by the save
 * policy. The options/save lane computes the flag from ROP1-B137/B273; this
 * guard keeps a detached strict-original host from holding on a stale flag.
 * @param {any} c
 * @param {boolean} holdCompletion
 * @returns {boolean}
 */
function holdPolicyAllows(c, holdCompletion) {
  if (!holdCompletion) return false;
  return rop1PatchEnabled(c, 'ROP1-B137') || rop1PatchEnabled(c, 'ROP1-B273');
}

/**
 * Approved ROP1-B137 (S15-01): the APK lets an owner-replacing
 * Cursor_doingOkKey preempt QuikSave_Render step 3 -> 2 before
 * GameData_SaveGame runs; the port holds only completions whose dispatch will replace the save owner until the save write frame.
 * The caller passes the policy-gated hold flag (the options/save lane owns
 * the ROP1-B137/B273 decision); this seam executes the hold.
 * @param {any} c
 * @param {any} receipt
 * @param {boolean} holdCompletion
 * @returns {boolean}
 */
function shouldHoldConfirmCompletion(c, receipt, holdCompletion) {
  if (!holdPolicyAllows(c, holdCompletion) || !receipt.motion) return false;
  const input = receipt.owner?.input;
  const current = input?.confirmation;
  const liveMode = input ? (input.visualMode ?? current?.mode) : null;
  if (!current || receipt.motion.sequence !== current.sequence || receipt.motion.mode !== liveMode) return false;
  if (!isFinalConfirmFrame(receipt.motion, input, liveMode, current)) return false;
  const live = sessionOf(c)?.snapshot();
  if (!isRoomIdle(live)) return false;
  const probe = resolveHoldProbe(c, input, live);
  return probeWouldReplaceOwner(c, probe.probeTrigger, probe.probeEventId);
}

/**
 * Complete one movement/idle paint receipt.
 * @param {any} receipt
 * @returns {void}
 */
function finishPassiveReceipt(receipt) {
  const input = receipt.owner.input;
  if (receipt.movement) {
    input.movementPainted(receipt.movement);
    if (receipt.nativeKeepJump === true && !input.movement) {
      // Approved ROP1-B340 strict-original: the APK never clears the item
      // cursor's motion 3, so re-arm the jump after the four-paint retire.
      input.setMovement(3, receipt.movement.direction, 'item');
    }
    return;
  }
  if (typeof input.idlePainted === 'function') input.idlePainted(receipt.idle);
  else input.movementPainted(receipt.idle);
}

/**
 * Cursor_doingOkKey dispatch order: eligible edge first, then armed-item use,
 * then the ordinary hotspot inspect. One chosen dispatch, no fallback.
 * @param {any} c
 * @param {any} live
 * @param {any} receipt
 * @returns {{ result: any, hit: any, after: any }}
 */
function dispatchCursorConfirm(c, live, receipt) {
  const state = stateOf(c);
  const session = sessionOf(c);
  const point = { x: live.cursor.x, y: live.cursor.y };
  const map = state.assets.maps.get(live.mapId);
  const contact = receipt.owner.input.contact;
  // Cursor_doingOkKey consumes the event selected by the last movement /
  // explicit CheckObject, not a narrower confirmation-frame hit test.
  const edge = contact?.edge ?? eligibleRoomEdge(live);
  let result = null;
  let hit = null;
  if (edge !== 0) {
    result = contact ? { edge, dispatched: session.moveEdge(edge) } : tryRoomEdge(session, live);
  } else if (tapUsesItem(state.menu.armedUseSlot, state.menu.useCursorArmed)) {
    hit = contact ? contact.hit : hitTest(point, live, map, state.assets.sprites);
    if (hit) {
      result = useTransferredItemOn(session, contact ? hit.eventId & 0xff : hit.eventId);
      state.menu.armedUseSlot = null;
      state.menu.useCursorArmed = false;
      // S06-V01/S11-R30-01/S05-V01: Cursor_doingOkKey 0x309e4 emits no text;
      // pack 1 writes no #status sentence, packs 2-6 keep it.
      if (session.gamePack?.id !== 1) notifyVia(c, '아이템을 사용했습니다.');
    }
  } else {
    result = contact ? {
      hit: contact.hit,
      dispatched: contact.hit !== null ? session.inspect(contact.hit.eventId & 0xff) : false,
    } : inspectAt(session, point, live, map, state.assets.sprites);
    hit = result.hit;
  }
  return { result, hit, after: session.snapshot() };
}

/**
 * Approved ROP1-B231 (S05-V03): the APK leaves the Render-stored room key in
 * _iKeyCode through the whole event (EventMgr_OnMsgEvent 0x377f0 never writes
 * it) and GameFrame_KeyProcess replays it when the room resumes; the port
 * drops every stored room key when this dispatch hands the frame to an event.
 * The same shared latch covers minigame entry (Approved ROP1-B256, S13-Y01):
 * mountMinigame builds a fresh minigame latch, so a stored room MENU/direction
 * key never reaches MiniGame_KeyProc and the instruction popup always paints.
 * @param {any} c
 * @param {any} after
 * @returns {void}
 */
function noteEventHandoff(c, after) {
  const session = sessionOf(c);
  if (!isRoomIdle(after)) {
    if (after?.wait === 'minigame' && rop1PatchEnabled(c, 'ROP1-B256')) {
      rop1FirePatch(c, 'ROP1-B256', 'finishNativeCursorPaint.minigameEntry.freshLatch', { mapId: after.mapId ?? null });
    }
    if (!rop1PatchEnabled(c, 'ROP1-B231')) return;
    const menu = menuOf(c);
    const quicksave = quicksaveOf(c);
    const hadReservation = Boolean(menu?.pendingNativeMenuOpen || quicksave?.pendingNativeQuickSave);
    const stored = session?.nativeCursorInput?.key;
    let dropped = null;
    if (stored && ROOM_DROPPED_KEY_KINDS.has(stored.kind)) {
      session.nativeCursorInput.takeKey();
      dropped = stored.kind;
    }
    clearPendingReservations(c);
    if (dropped !== null || hadReservation) {
      rop1FirePatch(c, 'ROP1-B231', 'finishNativeCursorPaint.eventHandoff.dropRoomKeys', { wait: after?.wait ?? null, kind: dropped });
    }
  }
}

/**
 * S21-V02: Cursor_doingOkKey -> EventMgr_tickEvent ends a no-yield function in
 * the same Render; the retiredEvent reset never runs, so reset here.
 * @param {any} c
 * @param {any} receipt
 * @param {any} live
 * @returns {void}
 */
function resetFrameAfterDispatchedConfirm(c, receipt, live) {
  const state = stateOf(c);
  const session = sessionOf(c);
  if (session?.gamePack?.id !== 1 || receipt.dispatched !== true || !isRoomIdle(session.snapshot())
    || session.snapshot().mapId !== live.mapId) return;
  state.screen.gameFrame = 0;
  if (typeof state.screen.flashlightPhase === 'number') state.screen.flashlightPhase = 0;
  state.screen.lastDialogueKey = null;
  const portraits = c.runtime?.portraits ?? c.ports?.portraits;
  if (portraits && typeof portraits.reset === 'function') portraits.reset();
}

/**
 * Only a current, successfully painted cursor can dispatch Cursor_doingOkKey.
 * @param {any} c
 * @param {any} receipt
 * @param {number} token
 * @param {{ deferMenuClose?: boolean, holdCompletion?: boolean }} [options]
 * @returns {boolean}
 */
function finishNativeCursorPaint(c, receipt, token, options = {}) {
  const { deferMenuClose = false, holdCompletion = false } = options ?? {};
  if (!receipt || receipt.owner !== currentNativeCursorOwner(c) || !gateCurrent(c, token)
    || token !== requestOf(c)) return false;
  receipt.dispatched = false;
  receipt.held = false;
  if (receipt.movement) {
    finishPassiveReceipt(receipt);
    return false; // Movement paint never dispatches an OK event.
  }
  if (receipt.idle) {
    finishPassiveReceipt(receipt);
    return false; // Idle paint never dispatches an OK event.
  }
  if (shouldHoldConfirmCompletion(c, receipt, holdCompletion)) {
    receipt.held = true;
    return false;
  }
  if (!receipt.owner.input.painted(receipt.motion)) return false;
  const session = sessionOf(c);
  const live = session.snapshot();
  if (!isRoomIdle(live)) return false;
  const outcome = dispatchCursorConfirm(c, live, receipt);
  receipt.dispatched = outcome.result?.dispatched === true;
  noteEventHandoff(c, outcome.after);
  // S05-V02: GameFrame_checkTouchPoint 0x3c700 stores the HUD key during this
  // Render and Cursor_doingOkKey 0x309e4 -> GameFrame_TimerPause 0x3d0cc never
  // clears it, so the next GameFrame_Process 0x3d784 executes it. Keep the
  // admitted key's reservation through the confirm pause (pauseTimer re-points
  // it to the new timerRun) so it acts at the next idle Process.
  if (shouldPauseTimerOnConfirm(outcome.result, outcome.hit, { nativeRop1: true })) {
    callLane(c, 'pauseTimer', { preserveKeys: true });
  }
  // drawCursor can replace GMenuFrame's callbacks with EventMgr callbacks.
  // Continue only drawMap's effect/focus suffix and the existing HUD, with
  // no synthetic Process, EventMgr_Render, or MainFrame reset.
  if (!deferMenuClose && nativeMenuIsOpen(c) && !isRoomIdle(session.snapshot())) {
    callLane(c, 'closeNativeMenuSilent');
  }
  consumeEntryEffectsLane(c, token);
  const lastSnap = stateOf(c).session.lastSnap;
  stateOf(c).screen.lastDialogueKey = dialogueKeyOf(lastSnap);
  syncPlacedBankLane(c, lastSnap);
  ensureTrackLane(c, callLane(c, 'trackKeyFor', lastSnap), token);
  const chrome = chromeOf(c);
  if (chrome) chrome.lastPanelSig = null;
  syncChromeLane(c);
  resetFrameAfterDispatchedConfirm(c, receipt, live);
  return true;
}

// ------------------------------ room input -------------------------------

/**
 * Queue a deferred advance for an old textbox/request identity.
 * @param {any} c
 * @param {number} nativeKey
 * @returns {void}
 */
function queueBusyAdvance(c, nativeKey) {
  const state = stateOf(c);
  const live = sessionOf(c);
  const inputSnap = live.snapshot();
  // Bind deferred Pack1 input before the latch exists too. A queued key
  // for an old request/textbox must never acknowledge a replacement with
  // the same authored text ID. Other packs retain their existing route.
  const owner = live.gamePack?.id === 1 ? {
    session: live,
    request: requestOf(c),
    mapId: inputSnap.mapId,
    wait: inputSnap.wait,
    dialogue: live.dialogue,
    popup: live.popup,
    queueHead: live.funcQueue?.[0],
  } : null;
  state.input.pendingActions.push({
    label: 'advance',
    thunk: () => {
      const session = sessionOf(c);
      if (!session) return;
      if (owner) {
        if (session !== owner.session || requestOf(c) !== owner.request || !gateCurrent(c, owner.request)) return;
        const next = session.snapshot();
        if (next.mapId !== owner.mapId || next.wait !== owner.wait
          || session.dialogue !== owner.dialogue || session.popup !== owner.popup
          || session.funcQueue?.[0] !== owner.queueHead) return;
      }
      advanceInput(c, nativeKey);
    },
  });
}

/**
 * Packs 2-6 page/reveal route inside the dialogue action.
 * @param {any} c
 * @param {any} liveSnap
 * @param {number} token
 * @returns {void}
 */
function advancePackDialoguePage(c, liveSnap, token) {
  const liveLayout = dialogueLayout(liveSnap, liveSnap.effectSprite !== null);
  if (!liveLayout) return;
  const pages = callLane(c, 'pagesForDialogue', liveSnap, liveLayout);
  if (!Array.isArray(pages) || pages.length === 0) return;
  const state = stateOf(c);
  const page = pages[Math.min(state.screen.pageIndex, pages.length - 1)];
  const total = flatPageItems(page).length;
  if (state.screen.revealShown < total
    || (liveSnap.gamePack?.id === 1 && state.screen.pagesCache.nativeRawOffset < page.rawEnd)) {
    // Partial click reveals the whole page first; the next click turns it.
    state.screen.revealShown = total;
    state.screen.pagesCache.nativeRawOffset = page.rawEnd;
    state.screen.pagesCache.nativePagePending = false;
    const session = sessionOf(c);
    state.session.lastSnap = session.snapshot();
    syncChromeLane(c);
    if (gateCurrent(c, token) && !paintBusy(c)) renderGameLane(c, token);
    return;
  }
  if (state.screen.pageIndex < pages.length - 1) {
    state.screen.pageIndex += 1;
    state.screen.revealShown = 0;
    state.screen.pagesCache.nativePagePending = false;
    syncChromeLane(c);
    if (gateCurrent(c, token) && !paintBusy(c)) renderGameLane(c, token);
    return;
  }
  sessionOf(c).advanceDialogue();
  callLane(c, 'afterResume', token);
}

/**
 * Dialogue click route: reveal/advance pages, then the session.
 * @param {any} c
 * @param {any} live
 * @param {number} token
 * @returns {void}
 */
function runDialogueAdvance(c, live, token) {
  const thunk = /** @param {any} actionToken */ (actionToken) => {
    const session = sessionOf(c);
    if (!session) return;
    const next = session.snapshot();
    if (next.wait !== 'dialogue') return;
    if (session.gamePack?.id === 1) {
      const inputSession = session;
      session.requestDialogueProceed?.(() => session === inputSession
        && requestOf(c) === actionToken && gateCurrent(c, actionToken), () => {
        const proceed = { textbox: inputSession.dialogue, result: 'pending' };
        callLane(c, 'tickDialogueReveal', inputSession.snapshot(), inputSession.dialogue, proceed);
        return proceed.result;
      });
      return;
    }
    advancePackDialoguePage(c, next, actionToken);
  };
  const run = c?.api?.runAction;
  if (typeof run === 'function') run.call(c.api, 'dialogue', thunk);
  else thunk(token);
}

/**
 * Native EventMgr_KeyPressed 0x379d0..0x379fc: OK/-2 zeroes _scriptDelay so
 * the opcode-14 wait completes on the next frame.
 * @param {any} live
 * @returns {void}
 */
function cutDelayWait(live) {
  try {
    live.cutDelay?.();
  } catch {
    /* expected: best-effort; the next tick completes the wait */
  }
}

/**
 * Exclusive input owners that swallow a generic advance, including the
 * native loader's NullKey hold and a pending native wait acknowledgement.
 * @param {any} c
 * @param {any} live
 * @param {any} inputSnap
 * @returns {boolean}
 */
function advanceInputBlocked(c, live, inputSnap) {
  if (quickSaveOwnsInput(c)) return true;
  if (nativeMenuIsOpen(c)) return true; // exclusive owner: menu keys only
  if (minigameOf(c)?.mg) return true; // the mounted minigame view owns all input
  if (live.gamePack?.id === 1 && live.hasPendingNativeWaitAck?.()) return true;
  // The native loader's NullKey owner drops input; do this before queuing
  // against async paint, so a loader-time key cannot leak into the next room.
  return live.gamePack?.id === 1 && inputSnap.wait === 'loader';
}

/**
 * Input: dismiss popups, reveal/advance pages, then the session; never
 * auto-advance. Input is serialized with async paint: while a paint owns the
 * flag the request is queued (never mutating the session mid-render, so a
 * later didRender can never ack a NEW sprite for an OLD paint).
 * @param {any} c
 * @param {number} [nativeKey]
 * @param {any} [keyEvent]
 * @returns {void}
 */
function advanceInput(c, nativeKey = -5, keyEvent = null) {
  const state = stateOf(c);
  const live = sessionOf(c);
  if (!state || !live || screenOf(c)?.screen !== 'game' || state.session.halt || state.session.paused) return;
  const inputSnap = live.snapshot();
  if (advanceInputBlocked(c, live, inputSnap)) return;
  // GameFrame_KeyPressed stores OK even while camera movement blocks
  // KeyProcess. Keep it in the native slot, including during async paint.
  if (live.gamePack?.id === 1 && isRoomIdle(inputSnap)) {
    confirmAt(c, inputSnap.cursor, nativeKey, keyEvent);
    return;
  }
  if (paintBusy(c)) {
    queueBusyAdvance(c, nativeKey);
    return;
  }
  const token = requestOf(c);
  const snap = live.snapshot();
  if (snap.error || snap.wait === 'blocked') return;
  if (snap.wait === 'popup') {
    // Popup dismiss only — never advanceDialogue while a popup waits.
    callLane(c, 'dismissPopupOfType', snap.popup?.type ?? 2);
    return;
  }
  if (snap.wait === 'delay') {
    cutDelayWait(live);
    return;
  }
  if (WAIT_NOTICE_TEXT[snap.wait]) {
    // These waits own their panels; the generic 다음 button never answers
    // choices, fakes minigames, confirms game overs, or leaves credits.
    // S06-sweep: EventMgr_KeyPressed 0x378fc returns silently for these waits
    // (select 0x37940 ble to 0x37920); pack 1 writes no #status sentence,
    // packs 2-6 keep it.
    if (live.gamePack?.id !== 1) notifyVia(c, WAIT_NOTICE_TEXT[snap.wait]);
    return;
  }
  if (snap.wait !== 'dialogue') {
    // Room idle: confirm the hotspot under the session cursor.
    if (isRoomIdle(snap)) confirmAt(c, { x: snap.cursor.x, y: snap.cursor.y });
    return;
  }
  runDialogueAdvance(c, live, token);
}

/**
 * @param {any} c
 * @param {{ x: number, y: number }} world
 * @param {number} nativeKey
 * @param {any} keyIdentity
 * @returns {void}
 */
function confirmPack1(c, world, nativeKey, keyIdentity) {
  const state = stateOf(c);
  const live = sessionOf(c);
  const snap = live.snapshot();
  if (state.session.paused || state.session.halt || minigameOf(c)?.mg || !isRoomIdle(snap)) return;
  const owner = currentNativeCursorOwner(c, true);
  if (!owner) return;
  // Approved ROP1-B88 (S05-01, round 8): the APK keeps the first stored key
  // (GameFrame_KeyPressed 0x3dc70..0x3dc80); this OK replaces it.
  if (!queueRoomKeyWithPatch(c, owner.input, { kind: 'ok', nativeKey, ...keyIdentity }, 'confirmAt.okKey')) return;
  const menu = menuOf(c);
  const quicksave = quicksaveOf(c);
  if (live.nativeCursorInput?.key?.kind !== 'menu' && menu) menu.pendingNativeMenuOpen = null;
  if (live.nativeCursorInput?.key?.kind !== 'quicksave' && quicksave) quicksave.pendingNativeQuickSave = null;
}

/**
 * @param {any} c
 * @param {{ x: number, y: number }} world
 * @param {number} token
 * @returns {void}
 */
function inspectAtRoomPoint(c, world, token) {
  const state = stateOf(c);
  const live = sessionOf(c);
  const snap = live.snapshot();
  if (!isRoomIdle(snap)) return;
  const point = { x: world.x, y: world.y };
  // Native touch move before OK: the camera follows per the Cursor_moveX
  // deadzone rule; the session call is optional-chained so the tree stays
  // runnable until the VM seam lands (PKG-A).
  try {
    live.touchMoveTo?.(point.x, point.y);
  } catch {
    /* expected: clamped/busy points still use the same hit order */
  }
  // Re-read after the move (Cursor_doingOkKey order): edge/hotspot dispatch
  // sees the post-move cursor and camera.
  const map = state.assets.maps.get(live.snapshot().mapId);
  const after = live.snapshot();
  // Native Cursor_doingOkKey 0x309e8: an eligible edge wins over any
  // overlapping hotspot or armed-item target. One chosen dispatch, no
  // fallback; the armed tuple is consumed only by the item path below.
  // The edge branch (0x30a64) never pauses the gas timer.
  if (eligibleRoomEdge(after) !== 0) {
    tryRoomEdge(live, after);
    callLane(c, 'afterResume', token);
    callLane(c, 'focusCanvas');
    return;
  }
  /** @type {any} */
  let result;
  let hit;
  if (tapUsesItem(state.menu.armedUseSlot, state.menu.useCursorArmed)) {
    hit = hitTest(point, after, map, state.assets.sprites);
    if (hit === null) {
      notifyVia(c, '아무 반응이 없습니다.');
      return;
    }
    result = useTransferredItemOn(live, hit.eventId);
    state.menu.armedUseSlot = null;
    state.menu.useCursorArmed = false;
    notifyVia(c, '아이템을 사용했습니다.');
  } else {
    result = inspectAt(live, point, after, map, state.assets.sprites);
    hit = result.hit;
    if (hit === null) {
      notifyVia(c, '아무 반응이 없습니다.');
      return;
    }
  }
  if (result && result.dispatched === false && result.hit === null) return;
  // Native Cursor_doingOkKey 0x30a44 GameFrame_TimerPause(1): freeze the gas
  // clock once a hotspot/item-use tap actually dispatched. The existing
  // idle-only resume in gameStep is the GameFrame_Process TimerPause(0)
  // counterpart (covers op-25 loads + destination entry events); a mid-event
  // opcode 22 still restarts through processEffects 'timer' -> startTimer.
  if (shouldPauseTimerOnConfirm(result, hit)) callLane(c, 'pauseTimer');
  callLane(c, 'afterResume', token);
  callLane(c, 'focusCanvas');
}

/**
 * @param {any} c
 * @param {{ x: number, y: number }} world
 * @returns {void}
 */
function runInspectAction(c, world) {
  const state = stateOf(c);
  if (!sessionOf(c) || screenOf(c)?.screen !== 'game' || state?.session?.halt || state?.session?.paused) return;
  const thunk = /** @param {any} token */ (token) => inspectAtRoomPoint(c, world, token);
  const run = c?.api?.runAction;
  if (typeof run === 'function') run.call(c.api, 'inspect', thunk);
  else thunk(requestOf(c));
}

/**
 * Confirm/investigate the hotspot at a world point (trigger type 1).
 * Native GameFrame_checkTouchPoint 0x3c840..0x3c874 runs the tap through
 * Cursor_forTouchMoveX/Y -> Cursor_moveDirectX/Y -> Cursor_moveX 0x31118 /
 * moveY 0x30e9c first (the camera follows by the deadzone-follow delta),
 * and only afterwards issues OK (-5 at 0x3c860..0x3c870, Cursor_doingOkKey
 * 0x309e4 order: eligible edge wins, then the hotspot/item-use dispatch).
 * An armed item is already fully selected, so the tap only enters item-use
 * cursor mode and inspects — it never reselects and never resets the actor.
 * @param {any} c
 * @param {{ x: number, y: number }} world
 * @param {number} [nativeKey]
 * @param {any} [keyEvent]
 * @returns {void}
 */
function confirmAt(c, world, nativeKey = -5, keyEvent = null) {
  const keyIdentity = keyEvent && typeof keyEvent === 'object'
    ? { code: keyEvent.code, keyChar: keyEvent.key } : null;
  if (quickSaveOwnsInput(c)) return;
  if (nativeMenuIsOpen(c)) return; // exclusive owner: no room dispatch beneath it
  if (terminalOwnsCanvas(c) || hasTypedTerminalPending(c)) return; // terminal owns canvas
  if (sessionOf(c)?.gamePack?.id === 1) {
    confirmPack1(c, world, nativeKey, keyIdentity);
    return;
  }
  runInspectAction(c, world);
}

// ------------------------------- installer -------------------------------

/**
 * Install the Pack-1 world-input lane on the shared host context. Registers
 * the original app.js seam names on `c.api`; every listed method is a thin
 * adapter over the module-level implementation.
 * @param {any} c
 * @returns {any}
 */
export function installRop1WorldInputLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) c.state = createRop1HostState({ patchPolicy: c.patchPolicy ?? null });
  if (!c.dom) c.dom = c.state.dom;
  registerRop1LaneApi(c, {
    advanceInput: /** @param {any} nativeKey @param {any} keyEvent */ (nativeKey, keyEvent) => advanceInput(c, nativeKey, keyEvent),
    currentNativeCursorOwner: (create = false) => currentNativeCursorOwner(c, create),
    queueNativeWorldPoint: /** @param {any} point */ (point) => queueNativeWorldPoint(c, point),
    consumeNativeWorldPoint: () => consumeNativeWorldPoint(c),
    processNativeCursorInput: () => processNativeCursorInput(c),
    syncNativeCursorMovementMode: () => syncNativeCursorMovementMode(c),
    releaseNativeRoomKey: /** @param {any} action @param {any} event */ (action, event) => releaseNativeRoomKey(c, action, event),
    nativeCursorPaintReceipt: /** @param {any} sceneState @param {any} scheduled */ (sceneState, scheduled) => nativeCursorPaintReceipt(c, sceneState, scheduled),
    finishNativeCursorPaint: /** @param {any} receipt @param {any} token @param {any} options */ (receipt, token, options) => finishNativeCursorPaint(c, receipt, token, options),
    confirmAt: /** @param {any} world @param {any} nativeKey @param {any} keyEvent */ (world, nativeKey, keyEvent) => confirmAt(c, world, nativeKey, keyEvent),
    eventLogicalPoint: /** @param {any} event */ (event) => eventLogicalPoint(event, c),
    eventZoneTapDecision: /** @param {any} logical @param {any} snap @param {any} packId @param {any} opts */ (logical, snap, packId, opts) => eventZoneTapDecision(logical, snap, packId, opts, c),
    skipEntryAllows: /** @param {any} snap @param {any} choiceState */ (snap, choiceState) => skipEntryAllows(snap, choiceState, c),
    shouldPauseTimerOnConfirm,
    eventWorldPoint: /** @param {any} event */ (event) => eventWorldPoint(event, c),
  });
  return c.api ?? null;
}
