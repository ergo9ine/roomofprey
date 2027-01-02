// @ts-check
/**
 * Pack-1 (`검은방`) Wave 4 Option-A lane: host frame loop, pacing engine and
 * app-visibility lifecycle.
 *
 * Extracted program slices (former `src/app.js` L15165-L17151):
 * - `nextTickAnchor`, `shouldSkipVisibleBlurForFocusLoss`,
 *   `hostKeyDeliveryAllowed`,
 * - the pack-1 gesture/frame-delivery gates (`pack1Gesture`,
 *   `pack1FrameDelivery`, `pack1InputLive`, `bindPackHostInput`) and the
 *   visible-blur key release (`releasePack1KeysOnVisibleBlur`,
 *   `shouldSkipKeyReleaseOnBlur`),
 * - `onAppHidden` / `onAppVisible` / `isAppHidden` (MainFrame_HideNotify /
 *   ShowNotify with their audio, playtime and timer ordering),
 * - `frameLoop(now)` (timerLoop admission, MIDAS timer re-arm, splash/title/
 *   game/minimap/menu cadences) and `gameStep(token)` (one Process/Render
 *   tick).
 *
 * `frameLoop` stays a callable function object carrying `.nativeTimer`,
 * `.nativeKeyCallback`, `.nativeBgmResume`, `.nativeInputHold` and
 * `.miniFrame`, exactly like the former app.js singleton. The lane registers
 * it on `c.api` AND `c.ports`/`c.runtime`, so `hostHandle(c, 'frameLoop')`
 * (`audio.js`, `minigames.js`) and `frameLoopOf(c)` (`chrome-frame.js`,
 * `menus-secondary.js`, `options-saves.js`, `choice-terminal.js`) resolve the
 * same object.
 *
 * PatchPolicy: every gated branch resolves `rop1PatchEnabled(c, 'ROP1-Bxx')`
 * and reports through `rop1FirePatch(c, 'ROP1-Bxx', site, detail, visual)`.
 * On `'patched'` the lane is behaviour-identical to app.js; under
 * `'strict-original'` (or an explicit override) the native ARM32 branch runs
 * and zero `patchFired` events are emitted.
 */

import { isRoomIdle } from '../application/player-actions.js';
import { getActiveGamePack } from '../../../game/active-pack.js';
import { GameHaltError } from '../application/vm.js';
import { TITLE_CADENCE_MS, TITLE_FRAME_COUNT } from '../presentation/render/title.js';
import { isEditableKeyTarget } from '../../../runtime/shell.js';
import { createBusyFrame, installBusyFrameInput } from '../presentation/ui/busy-frame.js';
import { createGestureGate, installHostGestureBoundary, observeHostLayout } from '../../../ui/gesture-gate.js';
import { keyForEvent } from '../presentation/ui/native-title-menu.js';
import { SPLASH_CADENCE_MS, splashTickDue } from '../presentation/ui/native-startup-splash.js';
import {
  ActiveLaneRegistry,
  createRop1HostState,
  isInspectMode,
  registerRop1LaneApi,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1RequestFrame,
  rop1WallNow,
} from './state.js';

/** Native 20 fps menu cadence (`MyTimer_setFrameRateMenu` 0x56760). */
const MENU_CADENCE_MS = 50;
/** MIDASKernelManager::timerLoop 0x6913c..0x69224 look-ahead window. */
const TIMER_LOOKAHEAD_MS = 10;
/** MyTimer_setTimerAfterPaint 0x567dc..0x567e8 minimum re-arm delay. */
const TIMER_WORK_FLOOR_MS = 30;
/** MainFrame_Process wraps only after the previous counter is > 1000. */
const MAIN_FRAME_WRAP = 1000;
/** Native title-load barrier owner for session-less callbacks. */
const NATIVE_TITLE_FRAME_LOAD_OWNER = Object.freeze({ title: true });
/** `?inspect=1` boot mirror (same expression as `src/app.js` `INSPECT`). */
const INSPECT = isInspectMode(typeof location === 'undefined' ? '' : location.search);

/** Last installed lane registry (standalone exports keep working without a context). */
/** @type {ActiveLaneRegistry<any>} */
const FRAME_LANES = new ActiveLaneRegistry();
/** Module mirrors for the exports tests call without a host context. */
const STANDALONE_CHROME = { appHidden: false };
const STANDALONE_INPUT = { pack1HostBoundary: null };
const STANDALONE_FRAME = { pack1FrameDelivery: null, pack1Gesture: null };

/* ------------------------------------------------------------------ *
 * Policy seams
 * ------------------------------------------------------------------ */

/**
 * Normalize a policy seam argument: a bare PatchPolicy, a `{ policy }` bag,
 * a host context `c`, or null all resolve through the canonical Pack-1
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
 * True when canonical patch `id` is enabled for this lane.
 * @param {any} c
 * @param {string} id
 * @returns {boolean}
 */
function patchOn(c, id) {
  return rop1PatchEnabled(c, id);
}

/**
 * Emit lane telemetry only for an enabled canonical patch.
 * @param {any} c
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @param {boolean} [visual]
 * @returns {boolean}
 */
function firePatch(c, id, site, detail = null, visual = false) {
  if (!patchOn(c, id)) return false;
  return rop1FirePatch(c, id, site, detail, visual);
}

/**
 * True when any of `ids` is enabled; the site then runs the ported branch.
 * @param {any} c
 * @param {string[]} ids
 * @returns {boolean}
 */
function anyPatchOn(c, ids) {
  for (const id of ids) {
    if (patchOn(c, id)) return true;
  }
  return false;
}

/**
 * Fire telemetry for each enabled id in `ids`.
 * @param {any} c
 * @param {string[]} ids
 * @param {string} site
 * @param {any} [detail]
 * @returns {void}
 */
function fireEachPatch(c, ids, site, detail = null) {
  for (const id of ids) {
    firePatch(c, id, site, detail);
  }
}

/* ------------------------------------------------------------------ *
 * Context and state resolvers
 * ------------------------------------------------------------------ */

/**
 * @param {any} c
 * @returns {any}
 */
function hostState(c) {
  return c?.state ?? null;
}

/**
 * Read a boot-owned singleton the way the sibling lanes do:
 * runtime -> ports -> api -> host context.
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function hostHandle(c, name) {
  if (!c || typeof c !== 'object') return null;
  if (c.runtime && c.runtime[name] !== undefined) return c.runtime[name];
  if (c.ports && c.ports[name] !== undefined) return c.ports[name];
  if (c.api && c.api[name] !== undefined) return c.api[name];
  return c[name] ?? null;
}

/**
 * Resolve one lane API function without optional-chaining noise per call.
 * @param {any} c
 * @param {string} name
 * @returns {Function | null}
 */
function laneApi(c, name) {
  const fn = c?.api ? c.api[name] : null;
  return typeof fn === 'function' ? fn : null;
}

/**
 * Bounded-arg lane API call (`fn(a, b, d, e)`), inert when unregistered.
 * @param {any} c
 * @param {string} name
 * @param {any} [a]
 * @param {any} [b]
 * @param {any} [d]
 * @param {any} [e]
 * @returns {any}
 */
function callLane(c, name, a, b, d, e) {
  const fn = laneApi(c, name);
  return fn ? fn(a, b, d, e) : undefined;
}

/** @param {any} c @returns {any} */
function screenBucket(c) {
  return hostState(c)?.screen ?? {};
}

/** @param {any} c @returns {any} */
function sessionBucket(c) {
  return hostState(c)?.session ?? {};
}

/** @param {any} c @returns {any} */
function timersBucket(c) {
  return hostState(c)?.timers ?? {};
}

/** @param {any} c @returns {any} */
function titleBucket(c) {
  return hostState(c)?.title ?? {};
}

/** @param {any} c @returns {any} */
function menuBucket(c) {
  return hostState(c)?.menu ?? {};
}

/** @param {any} c @returns {any} */
function chromeBucket(c) {
  return hostState(c)?.chrome ?? STANDALONE_CHROME;
}

/** @param {any} c @returns {any} */
function terminalBucket(c) {
  return hostState(c)?.terminal ?? {};
}

/** @param {any} c @returns {any} */
function inputBucket(c) {
  return hostState(c)?.input ?? STANDALONE_INPUT;
}

/** @param {any} c @returns {any} */
function quicksaveBucket(c) {
  return hostState(c)?.quicksave ?? {};
}

/** @param {any} c @returns {any} */
function minigameBucket(c) {
  return hostState(c)?.minigame ?? {};
}

/** @param {any} c @returns {any} */
function optionsBucket(c) {
  return hostState(c)?.options ?? {};
}

/** @param {any} c @returns {any} */
function gamePackOf(c) {
  const injected = hostHandle(c, 'gamePack');
  if (injected && Number.isInteger(injected.id)) return injected;
  try {
    return getActiveGamePack();
  } catch {
    /* expected: a detached harness may omit the pack registry */
    return null;
  }
}

/**
 * Boot pack id. The lane treats an unknown registry as Pack 1, like app.js.
 * @param {any} c
 * @returns {number}
 */
function packIdOf(c) {
  return gamePackOf(c)?.id ?? 1;
}

/**
 * @param {any} c
 * @returns {any}
 */
function sessionOf(c) {
  return sessionBucket(c).session ?? null;
}

/**
 * @param {any} c
 * @returns {number}
 */
function requestOf(c) {
  return sessionBucket(c).request ?? 0;
}

/**
 * @param {any} c
 * @returns {string}
 */
function screenOf(c) {
  return screenBucket(c).screen ?? 'loading';
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function appHiddenOf(c) {
  const chrome = chromeBucket(c);
  return chrome?.appHidden === true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function pausedOf(c) {
  return sessionBucket(c).paused === true;
}

/**
 * @param {any} c
 * @returns {any}
 */
function haltOf(c) {
  return sessionBucket(c).halt ?? null;
}

/**
 * @param {any} c
 * @returns {number}
 */
function gameTickMsOf(c) {
  const value = optionsBucket(c).gameTickMs;
  return typeof value === 'number' ? value : 55;
}

/** @param {any} c @returns {any} */
function audioOwnerOf(c) {
  const getter = c?.api?.getAudioOwner;
  if (typeof getter === 'function') {
    try {
      const owner = getter();
      if (owner) return owner;
    } catch {
      /* expected: an audio owner getter may reject a detached harness */
    }
  }
  return hostHandle(c, 'audioOwner') ?? null;
}

/** @param {any} c @returns {any} */
function paintOwnerOf(c) {
  return hostHandle(c, 'paintOwner');
}

/** @param {any} c @returns {any} */
function nativeMenuOf(c) {
  const raw = hostHandle(c, 'nativeMenu');
  return typeof raw === 'function' ? raw() : raw;
}

/** @param {any} c @returns {boolean} */
function nativeMenuIsOpen(c) {
  const menu = nativeMenuOf(c);
  return Boolean(menu && typeof menu.isOpen === 'function' && menu.isOpen());
}

/** @param {any} c @returns {any} */
function minimapOf(c) {
  return hostHandle(c, 'minimapController');
}

/** @param {any} c @returns {boolean} */
function minimapIsOpen(c) {
  const controller = minimapOf(c);
  return Boolean(controller && typeof controller.isOpen === 'function' && controller.isOpen());
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function paintBusy(c) {
  const owner = paintOwnerOf(c);
  if (!owner || typeof owner.busy !== 'function') return false;
  try {
    return owner.busy() === true;
  } catch {
    /* expected: a detached paint owner may reject a probe */
    return false;
  }
}

/**
 * @param {any} c
 * @returns {any}
 */
function frameDeliveryOf(c) {
  const raw = hostHandle(c, 'pack1FrameDelivery');
  if (raw !== null && raw !== undefined) return raw;
  return c ? null : STANDALONE_FRAME.pack1FrameDelivery;
}

/**
 * @param {any} c
 * @returns {any}
 */
function gestureOf(c) {
  const raw = hostHandle(c, 'pack1Gesture');
  if (raw !== null && raw !== undefined) return raw;
  return c ? null : STANDALONE_FRAME.pack1Gesture;
}

/**
 * @param {any} c
 * @returns {any}
 */
function frameLoopOf(c) {
  const raw = hostHandle(c, 'frameLoop');
  if (typeof raw === 'function') return raw;
  if (c) return null;
  return FRAME_LANES.current()?.loop ?? frameLoop;
}

/**
 * @param {any} c
 * @returns {any}
 */
function docOf(c) {
  const dom = c?.dom ?? hostState(c)?.dom ?? {};
  const node = dom?.canvas ?? dom?.frameWrap ?? dom?.status ?? null;
  const owner = node && typeof node === 'object' ? node.ownerDocument : null;
  if (owner) return owner;
  return typeof document === 'undefined' ? null : document;
}

/**
 * Monotonic host clock (`gameTouchClock`), never advancing backwards.
 * @param {any} c
 * @returns {number}
 */
function monotonicNow(c) {
  const clock = laneApi(c, 'gameTouchClock');
  if (clock) {
    try {
      const value = Number(clock());
      if (Number.isFinite(value)) return value;
    } catch {
      /* expected: a detached clock seam may reject a probe */
    }
  }
  try {
    return rop1PerfNow(c);
  } catch {
    /* expected: the monotonic clock may be unavailable */
  }
  return rop1WallNow(c);
}

/**
 * Frame reservation clock. Approved ROP1-B66: the APK reads wall-clock ftime,
 * so a backward correction stalls callbacks; the port uses one monotonic
 * clock for every reservation. Strict-original keeps the wall clock.
 * @param {any} c
 * @returns {number}
 */
function frameClock(c) {
  if (patchOn(c, 'ROP1-B66')) return Math.trunc(monotonicNow(c));
  return rop1WallNow(c);
}

/**
 * Entry clock for one frame (also reports the B66 site once per frame).
 * @param {any} c
 * @returns {number}
 */
function frameEntryClock(c) {
  if (!patchOn(c, 'ROP1-B66')) return rop1WallNow(c);
  const now = Math.trunc(monotonicNow(c));
  firePatch(c, 'ROP1-B66', 'frame-loop:monotonic-clock', { now });
  return now;
}

/**
 * Playtime wall sample. Approved ROP1-B70/B83: monotonic wall-clock samples
 * whose negative elapsed spans are excluded; strict-original reads signed
 * wall-clock deltas.
 * @param {any} c
 * @returns {number}
 */
function playtimeWallClock(c) {
  if (anyPatchOn(c, ['ROP1-B70', 'ROP1-B83'])) return Math.trunc(monotonicNow(c));
  return rop1WallNow(c);
}

/* ------------------------------------------------------------------ *
 * Pure tick helpers
 * ------------------------------------------------------------------ */

/**
 * Phase-preserving next tick anchor (native MyTimer_setTimerAfterPaint).
 * @param {number} lastTick
 * @param {number} now
 * @param {number} period
 * @returns {number}
 */
export function nextTickAnchor(lastTick, now, period) {
  if (!Number.isFinite(period) || period <= 0) throw new RangeError('app: tick period must be positive');
  if (!Number.isFinite(lastTick) || !Number.isFinite(now)) return now;
  return Math.max(lastTick + period, now + TIMER_WORK_FLOOR_MS - period);
}

/**
 * v6 lambda188 0x3cea8: readiness/pause is checked at guest delivery.
 * @param {boolean} [hidden]
 * @param {boolean} [ready]
 * @returns {boolean}
 */
export function hostKeyDeliveryAllowed(hidden = false, ready = true) {
  return ready && !hidden && (typeof document === 'undefined' || document.hidden !== true);
}

/**
 * Audio-track key for a GameSession snapshot ({id,enabled,selected}).
 * @param {any} snap
 * @returns {string | null}
 */
function trackKeyForSnap(snap) {
  const bgm = snap?.bgm;
  if (!bgm) return null;
  if (bgm.enabled === 0 || bgm.stopped) return 'stop';
  if (bgm.id === null || bgm.id === undefined) return null;
  return `bgm:${bgm.id}`;
}

/**
 * MainFrame_Process counter advance shared by every room/title owner.
 * @param {any} c
 * @returns {void}
 */
function advanceMainFrameCounter(c) {
  const screen = screenBucket(c);
  screen.gameFrame = screen.gameFrame > MAIN_FRAME_WRAP ? 0 : screen.gameFrame + 1;
}

/**
 * Approved ROP1-B234 (S18-V03): advance with the counter. Native derives the
 * flashlight radius from the global 0..1001 counter, so the strict branch
 * keeps that derived phase and loses it at the 1001 -> 0 wrap.
 * @param {any} c
 * @param {string} site
 * @returns {void}
 */
function advanceMainFrame(c, site) {
  advanceMainFrameCounter(c);
  const screen = screenBucket(c);
  if (!patchOn(c, 'ROP1-B234')) {
    if (typeof screen.gameFrame === 'number') screen.flashlightPhase = Math.abs(screen.gameFrame | 0) % 4;
    return;
  }
  screen.flashlightPhase = ((typeof screen.flashlightPhase === 'number' ? screen.flashlightPhase : 0) + 1) & 3; // Approved ROP1-B234 (S18-V03): advance with the counter.
  firePatch(c, 'ROP1-B234', site, { frame: screen.gameFrame, phase: screen.flashlightPhase });
}

/**
 * MainFrame reset (event retire / loader boundary): the counter restarts at
 * zero, so the native derived phase restarts at zero too.
 * @param {any} c
 * @param {string} site
 * @returns {void}
 */
function resetMainFrame(c, site) {
  const screen = screenBucket(c);
  screen.gameFrame = 0;
  if (!patchOn(c, 'ROP1-B234')) {
    screen.flashlightPhase = 0;
    return;
  }
  if (typeof screen.flashlightPhase === 'number') screen.flashlightPhase = 0; // Approved ROP1-B234 (S18-V03): reset with the counter.
  firePatch(c, 'ROP1-B234', site, { frame: 0, phase: 0 });
}

/* ------------------------------------------------------------------ *
 * Visibility predicates, pack-1 input gates and visible-blur release
 * ------------------------------------------------------------------ */

/**
 * v6 window-focus rule (MainActivity.onWindowFocusChanged mid 244
 * 0x3dacc: `if-eqz v1 -> return` on focus loss, enterImmersiveMode only
 * on gain - no guest event either way), packs 1-4 (pack 1/4 dex bodies
 * byte-identical; packs 2/3 share the host). A window blur that leaves
 * the page visible is NOT an app-hide: touch/pause listeners skip it, while
 * pack 1 queues cancelled key releases (dispatchKeyEvent 0x3d574 -> queueKey).
 * Hidden/unknown states keep the legacy hide (real suspends pause once).
 * @param {any} [source] host context or patch policy
 * @returns {boolean}
 */
export function shouldSkipVisibleBlurForFocusLoss(source = null) {
  try {
    const c = lanePolicyContext(source);
    const packId = c ? packIdOf(c) : (gamePackOf(null)?.id ?? null);
    if (packId !== 1 && packId !== 2 && packId !== 3 && packId !== 4 && packId !== 5) return false;
    const doc = docOf(c);
    return Boolean(doc) && doc.hidden === false;
  } catch {
    /* expected: a detached harness may omit the DOM or pack registry */
    return false;
  }
}

/**
 * v6 key rule on focus loss (packs 2-4): no dex word synthesizes a key event
 * when the window loses focus (244 is silent), and lambda188 drops key UPs
 * while a pause is requested; pack 1 routes visible blur through
 * releasePack1KeysOnVisibleBlur (S21-V02). Unknown (non-DOM harness) states
 * keep legacy.
 * @param {any} [source] host context or patch policy
 * @returns {boolean}
 */
export function shouldSkipKeyReleaseOnBlur(source = null) {
  try {
    const c = lanePolicyContext(source);
    const packId = c ? packIdOf(c) : (gamePackOf(null)?.id ?? null);
    if (packId !== 1 && packId !== 2 && packId !== 3 && packId !== 4) return false;
    return Boolean(docOf(c));
  } catch {
    /* expected: a detached harness may omit the DOM or pack registry */
    return false;
  }
}

/**
 * v6 lambda188 0x3cea8 / S16-V01: native delivery readiness for the pack-1
 * guest key pipeline.
 * @param {any} [c]
 * @returns {boolean}
 */
export function pack1InputLive(c = null) {
  const context = c ?? FRAME_LANES.current()?.c ?? null;
  const delivery = frameDeliveryOf(context);
  if (delivery?.delivering === 'touch') {
    return !delivery.guestPaused && !pausedOf(context) && !haltOf(context)
      && screenOf(context) !== 'loading';
  }
  return hostKeyDeliveryAllowed(
    appHiddenOf(context) || pausedOf(context) || Boolean(haltOf(context)),
    screenOf(context) !== 'loading',
  );
}

/**
 * @param {any} c
 * @param {any} event
 * @param {boolean} release
 * @returns {string | null}
 */
function guestKeyAction(c, event, release) {
  // The input lane registers `keyActionFor`; until it is installed the
  // native title-menu key map below is the only mapping available.
  const mapper = laneApi(c, 'keyActionFor');
  if (!mapper) return null;
  const action = release
    ? mapper({ key: event.key, code: event.code, target: event.target, ctrlKey: event.ctrlKey,
      altKey: event.altKey, metaKey: event.metaKey, isComposing: event.isComposing,
      activeElement: { tagName: '' } }, { release: true })?.action
    : mapper(event)?.action;
  return action ?? null;
}

/**
 * Android queues raw OK even while a newly mounted mini button owns browser
 * focus. Its default click cannot stand in for that queued key.
 * MainActivity.dispatchKeyEvent (DEX 0x3d574 pc0x11..0x19 and
 * 0x3d5c4..0x3d5e2) maps UP with toWipiKey alone and queues event3 next to
 * the DOWN; GameFrame_KeyReleased 0x3d038..0x3d048 then clears the slot
 * GameFrame_KeyPressed 0x3dc8c stored, even before its Process. A physical UP
 * therefore keeps the release mapping and the physical-UP exemptions from the
 * DOWN-only modifier/editable/focus guards instead of overtaking the queued
 * DOWN.
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function isPack1GuestKey(c, event) {
  const release = event.type === 'keyup';
  const action = guestKeyAction(c, event, release);
  if (action) return action !== 'sound' && action !== 'fullscreen';
  if (release) return event.key !== 'Tab' && keyForEvent(event, true) !== null;
  // S17 GameOver_StepKeyPress 0x3de80 accepts unmapped keys too;
  // their JNI delivery takes the same mutex at 0x653f8.
  return !event.ctrlKey && !event.altKey && !event.metaKey && !event.isComposing
    && !isEditableKeyTarget(event.target) && event.key !== 'Tab' && keyForEvent(event, true) !== null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function pack1PointerTarget(c) {
  const mini = hostState(c)?.minigame?.mg ?? null;
  const canvas = c?.dom?.canvas ?? hostState(c)?.dom?.canvas ?? null;
  return (mini?.presentation ? mini.view?.currentCanvas?.() : null) ?? canvas;
}

/**
 * Install the pack-1 busy-frame input boundary on the document.
 * @param {any} c
 * @returns {void}
 */
function installPack1FrameInput(c) {
  const doc = docOf(c);
  const delivery = frameDeliveryOf(c);
  if (!delivery || !doc || typeof doc.addEventListener !== 'function') return;
  if (c?.runtime?.pack1FrameInputInstalled === true) return;
  const signal = typeof AbortController === 'function' ? new AbortController() : null;
  try {
    installBusyFrameInput(/** @type {any} */ ({
      owner: doc,
      frame: delivery,
      isGuestKey: /** @param {any} event @returns {boolean} */ (event) => isPack1GuestKey(c, event),
      pointerTarget: () => pack1PointerTarget(c),
      gesture: gestureOf(c),
      signal: signal ? signal.signal : null,
    }));
    if (c?.runtime) c.runtime.pack1FrameInputInstalled = true;
    if (signal) c?.addCleanup?.(() => { try { signal.abort(); } catch { /* expected: input teardown is best-effort */ } });
  } catch {
    /* expected: a harness document may reject capture listeners */
  }
}

/**
 * Create (or reuse) the pack-1 frame-delivery and gesture gates for `c`.
 * @param {any} c
 * @returns {void}
 */
function ensurePack1Gates(c) {
  if (packIdOf(c) !== 1) {
    if (c.ports) {
      if (c.ports.pack1FrameDelivery === undefined) c.ports.pack1FrameDelivery = null;
      if (c.ports.pack1Gesture === undefined) c.ports.pack1Gesture = null;
    }
    return;
  }
  const runtime = c.runtime && typeof c.runtime === 'object' ? c.runtime : null;
  let delivery = frameDeliveryOf(c);
  if (!delivery) {
    delivery = createBusyFrame(/** @type {any} */ ({
      ready: () => screenOf(c) !== 'loading' && !haltOf(c),
    }));
  }
  let gesture = gestureOf(c);
  if (!gesture) gesture = createGestureGate();
  if (runtime) {
    runtime.pack1FrameDelivery = delivery;
    runtime.pack1Gesture = gesture;
  }
  if (c.ports) {
    c.ports.pack1FrameDelivery = delivery;
    c.ports.pack1Gesture = gesture;
  }
  installPack1FrameInput(c);
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
function choiceRefOverWait(c, snap) {
  return nativeMenuIsOpen(c)
    && nativeMenuOf(c)?.snapshot?.()?.choiceRef === true
    && !isRoomIdle(snap);
}

/**
 * @param {any} rawKey
 * @returns {boolean}
 */
function isDirectionRawKey(rawKey) {
  return rawKey === -1 || rawKey === -2 || rawKey === -3 || rawKey === -4
    || rawKey === 50 || rawKey === 52 || rawKey === 54 || rawKey === 56;
}

/**
 * @param {any} input
 * @param {boolean} isDirectionRaw
 * @param {any} heldRawKey
 * @returns {number}
 */
function blurDirectionRaw(input, isDirectionRaw, heldRawKey) {
  if (isDirectionRaw) return heldRawKey;
  if (Number.isInteger(input.key.nativeKey)) return input.key.nativeKey;
  if (input.key.dy < 0) return -1;
  if (input.key.dy > 0) return -2;
  return input.key.dx < 0 ? -3 : -4;
}

/**
 * Focus-loss cancel of a held room direction during an event wait.
 * Approved ROP1-B06 (S05-V01, round 18): releasing a direction while ANY
 * event wait owns input (camera/delay/shake/fade/popup/effect as well as
 * dialogue) must stop that held movement when the room resumes. The APK's
 * EventMgr_OnMsgEvent installs MainFrame_NullKey 0x4d978 for key-up, so the
 * hold in _iKeyCode survives until a later key-up reaches
 * GameFrame_KeyReleased 0x3cfe4 (0x3d048 clears any key); the port ends the
 * matching direction now. Keep the active OK motion.
 * @param {any} c
 * @param {any} input
 * @param {boolean} isDirectionRaw
 * @param {any} heldRawKey
 * @returns {boolean} true when the frame was consumed
 */
function releaseBlurDirectionDuringWait(c, input, isDirectionRaw, heldRawKey) {
  if (!patchOn(c, 'ROP1-B06')) {
    // Native (MainFrame_NullKey 0x4d978): the key-up is dropped by the event
    // owner, so the held direction survives until the room resumes.
    return true;
  }
  const dirRaw = blurDirectionRaw(input, isDirectionRaw, heldRawKey);
  input.releaseKey(dirRaw, { force: true });
  firePatch(c, 'ROP1-B06', 'frame-loop:visible-blur-direction', { rawKey: dirRaw });
  return true;
}

/**
 * Idle direction lift: latch an unprocessed press for the next Process.
 * Approved ROP1-B90 (S05-12, round 8): GameFrame_KeyReleased 0x3cfe4 clears
 * _iKeyCode even when KeyProcess 0x3d784 has not run yet, so a press+release
 * inside one frame is lost. The port latches that unprocessed press (and its
 * menu/quicksave reservation) for the next Process only outside a cursor pan:
 * a camera-gated GameFrame_KeyProcess 0x3d7ac..0x3d7b4 drops the press at the
 * gate, so the reservation never survives the pan (S05-01).
 * Approved ROP1-B123 (S18-03): GameFrame_KeyReleased 0x3cfe4 samples ftime in
 * the APK; the port stamps the monotonic clock so a correction cannot reshape
 * the latched hold.
 * @param {any} c
 * @param {any} input
 * @param {boolean} isDirectionRaw
 * @returns {void}
 */
function latchIdleBlurRelease(c, input, isDirectionRaw) {
  // Approved ROP1-B90 (S05-12, round 8) / ROP1-B123 (S18-03): an idle
  // direction lift must latch a press no Process has seen for the next
  // tick instead of dropping it; delegate to the room key-release owner.
  // S05-01: MainActivity.onWindowFocusChanged (classes.dex 0x3dacc) sends
  // nothing on focus loss and GameFrame_KeyProcess (0x3d784) returns at the
  // camera gate without clearing _iKeyCode, so touch-stored keys survive;
  // only physically held keyboard keys are cancelled by InputDispatcher.
  if (!patchOn(c, 'ROP1-B90')) {
    // Native GameFrame_KeyReleased 0x3cfe4 clears _iKeyCode immediately, so
    // an unprocessed press is lost. Bypass the port's latch entirely.
    if (isDirectionRaw || input.key !== null) input.releaseKey(undefined, { force: true });
    return;
  }
  const rawCode = input.key && typeof input.key.code === 'string' ? input.key.code : '';
  const rawChar = input.key && typeof input.key.keyChar === 'string' ? input.key.keyChar : '';
  const keyIsPhysical = rawCode !== '' || rawChar !== '';
  if (!isDirectionRaw && !keyIsPhysical) return;
  const releaseNativeRoomKey = laneApi(c, 'releaseNativeRoomKey');
  if (releaseNativeRoomKey) releaseNativeRoomKey(undefined);
  else input.releaseKey(undefined);
  firePatch(c, 'ROP1-B90', 'frame-loop:visible-blur-latch', { direction: isDirectionRaw });
  firePatch(c, 'ROP1-B123', 'frame-loop:visible-blur-latch-clock', { direction: isDirectionRaw });
}

/**
 * @param {any} snap
 * @returns {boolean}
 */
function roomIdleForSnap(snap) {
  if (!snap) return true;
  if (typeof isRoomIdle === 'function') return isRoomIdle(snap);
  return snap.error == null && snap.wait == null
    && (!Array.isArray(snap.queue) || snap.queue.length === 0);
}

/**
 * @param {any} c
 * @param {boolean} choiceRefWait
 * @returns {boolean}
 */
function roomBlurBlocked(c, choiceRefWait) {
  if (screenOf(c) !== 'game') return true;
  if (hostState(c)?.minigame?.mg) return true;
  if (nativeMenuIsOpen(c) && !choiceRefWait) return true;
  if (minimapIsOpen(c)) return true;
  return callLane(c, 'quickSaveOwnsInput') === true;
}

/**
 * Room half of a visible-blur cancel: drop/normalize the held room key.
 * @param {any} c
 * @returns {void}
 */
function deliverRoomBlurRelease(c) {
  const liveSession = sessionOf(c);
  const input = liveSession?.gamePack?.id === 1 ? liveSession.nativeCursorInput : null;
  if (!input || input.pendingRelease) return;
  const snap = typeof liveSession.snapshot === 'function' ? liveSession.snapshot() : null;
  const roomIdle = roomIdleForSnap(snap);
  // S05-03: the menu guard stays for the room notebook, except while the
  // choice-reference notebook (choiceRef) is open over a non-idle event
  // wait, where Approved ROP1-B06 must still drop a released direction.
  if (roomBlurBlocked(c, choiceRefOverWait(c, snap))) return;
  const heldRawKey = input.directionKeys?.currentRawKey;
  const isDirectionRaw = isDirectionRawKey(heldRawKey);
  if (!roomIdle && (isDirectionRaw || input.key?.kind === 'direction')) {
    releaseBlurDirectionDuringWait(c, input, isDirectionRaw, heldRawKey);
    return;
  }
  if (roomIdle && (isDirectionRaw || input.key !== null)) {
    latchIdleBlurRelease(c, input, isDirectionRaw);
  }
}

/**
 * @param {any} entry
 * @returns {boolean}
 */
function isEnterKeyEntry(entry) {
  return entry?.key === 'Enter' && entry?.code === 'Enter';
}

/**
 * @param {any} entry
 * @returns {any}
 */
function queuedMiniRelease(entry) {
  return entry.physicalCode ? { ...entry.event, code: entry.physicalCode } : entry.event;
}

/**
 * @param {any} ctl
 * @returns {any}
 */
function miniQueuedTail(ctl) {
  if (!Array.isArray(ctl._queuedNativeKeys) || ctl._queuedNativeKeys.length === 0) return null;
  return ctl._queuedNativeKeys[ctl._queuedNativeKeys.length - 1];
}

/**
 * @param {any} c
 * @param {any} ctl
 * @returns {boolean}
 */
function miniTouchHeld(c, ctl) {
  const gesture = gestureOf(c);
  if ((ctl._gesture?.trackedIds?.length ?? 0) > 0) return true;
  return (gesture?.trackedIds?.length ?? 0) > 0;
}

/**
 * @param {any} ctl
 * @param {boolean} touchHeld
 * @returns {boolean}
 */
function miniDryerFallback(ctl, touchHeld) {
  if (ctl.nativeDryerInput || ctl.session?.id !== 1 || touchHeld) return false;
  return ctl.session.snapshot?.()?.holding !== null;
}

/**
 * @param {any} c
 * @param {any} ctl
 * @param {boolean} hadEnterKeyDown
 * @returns {any}
 */
function miniBlurFlags(c, ctl, hadEnterKeyDown) {
  const pendingKey = ctl._pendingNativeKey;
  const queuedTail = miniQueuedTail(ctl);
  const touchHeld = miniTouchHeld(c, ctl);
  const dryerSession = ctl.session?.id === 1;
  const touchOwnsPending = dryerSession && touchHeld && isEnterKeyEntry(pendingKey) && !hadEnterKeyDown;
  const touchOwnsQueued = dryerSession && touchHeld && isEnterKeyEntry(queuedTail?.event) && !hadEnterKeyDown;
  return {
    pendingKey,
    queuedTail,
    releasePending: pendingKey !== null && pendingKey !== undefined
      && !ctl._pendingNativeKeyReleased && !touchOwnsPending,
    releaseQueued: Boolean(queuedTail) && !queuedTail.released && !touchOwnsQueued,
    dryerFallback: miniDryerFallback(ctl, touchHeld),
  };
}

/**
 * Approved ROP1-B224 (S13-01): the focus-loss cancel ends any active
 * Dry direction tap (held or already released) before its Render; the
 * APK cleared the latch at MiniGame_KeyReleased 0x53f60, so drop it.
 * @param {any} c
 * @param {any} ctl
 * @returns {void}
 */
function dropMiniRetainedMove(c, ctl) {
  if (patchOn(c, 'ROP1-B224')) {
    ctl.dropRetainedNativeMove?.();
    firePatch(c, 'ROP1-B224', 'frame-loop:visible-blur-dryer-tap');
    return;
  }
  // Native MiniGame_KeyReleased 0x53f60 already cleared the latch, so the
  // port's retained mirror must not survive the focus-loss cancel either.
  ctl.dropRetainedNativeMove?.();
}

/**
 * Minigame half of a visible-blur cancel (S22-01): InputDispatcher cancels
 * every physically held key on focus loss (ACTION_UP | FLAG_CANCELED), and
 * MainActivity.dispatchKeyEvent (classes.dex 0x3d574 pc 0x0020..0x0033) turns
 * each into guest event 3; MiniGame_KeyReleased 0x53f20 clears the queued hold
 * too (0x53f5c..0x53f60).
 * @param {any} c
 * @param {any} ctl
 * @param {boolean} hadEnterKeyDown
 * @returns {void}
 */
function deliverMiniBlurRelease(c, ctl, hadEnterKeyDown) {
  const flags = miniBlurFlags(c, ctl, hadEnterKeyDown);
  if (flags.releasePending) ctl.routeKeyUp?.(flags.pendingKey);
  if (flags.releaseQueued) ctl.routeKeyUp?.(queuedMiniRelease(flags.queuedTail));
  else if (flags.dryerFallback) ctl.routeKeyUp?.({ key: 'Enter', code: 'Enter' });
  dropMiniRetainedMove(c, ctl);
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function blurReleaseBlocked(c) {
  return appHiddenOf(c)
    || pausedOf(c)
    || Boolean(haltOf(c))
    || screenOf(c) === 'loading'
    || docOf(c)?.hidden === true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function deliveredEnterKeyDown(c) {
  const frame = frameDeliveryOf(c);
  return Boolean(
    frame?.physicalKeys?.has?.('Enter')
    || frame?.physicalKeys?.has?.('NumpadEnter')
    || frame?.physicalKeys?.has?.('Space')
    || frame?.physicalKeys?.has?.(' '),
  );
}

/**
 * Deliver the queued visible-blur key release to the current guest owner.
 * @param {any} c
 * @returns {void}
 */
function deliverPack1VisibleBlur(c) {
  if (!pack1InputLive(c)) return;
  if (blurReleaseBlocked(c)) return;
  const ctl = hostState(c)?.minigame?.mg?.controller ?? null;
  if (ctl && !ctl.destroyed && !ctl.finished && ctl.ready !== false && ctl.active !== false) {
    deliverMiniBlurRelease(c, ctl, deliveredEnterKeyDown(c));
    return;
  }
  deliverRoomBlurRelease(c);
}

/**
 * S21-V02: MainActivity.onWindowFocusChanged (classes.dex 0x3dacc) pauses
 * nothing on window-focus loss, while Android's InputDispatcher cancels any
 * held key with ACTION_UP | FLAG_CANCELED and MainActivity.dispatchKeyEvent
 * (classes.dex 0x3d574, pc 0x0020..0x002f) maps every non-DOWN action to
 * guest event 3 (KeyReleased) via GameSurface.queueKey -> lambda$queueKey$2
 * (0x3cea8). Pack 1 delivers that release through pack1FrameDelivery without
 * pausing or hiding, preserving S21-01 input hold and B113/B81 Hide rules.
 * @param {any} [event]
 * @param {any} [source] host context
 * @returns {void}
 */
export function releasePack1KeysOnVisibleBlur(event = null, source = null) {
  const c = lanePolicyContext(source) ?? FRAME_LANES.current()?.c ?? null;
  if (!c || packIdOf(c) !== 1) return;
  if (event && typeof event === 'object') {
    const seen = ((/** @type {any} */ (releasePack1KeysOnVisibleBlur)).seen ??= new WeakSet());
    if (seen.has(event)) return;
    seen.add(event);
  } else if ((/** @type {any} */ (releasePack1KeysOnVisibleBlur)).turnQueued) {
    return;
  }
  // Window focus loss only cancels a physical keyboard key (InputDispatcher
  // sends its ACTION_UP|FLAG_CANCELED). Holds synthesized by a touch hit
  // have no Android key event to deliver, so they must survive. The frame
  // records a DOWN at ingress even while the GL queue is busy; Hide retires
  // the set because a key-up in another window is dropped by
  // lambda$queueKey$2 0x3cea8 (guestPaused) and is never delivered.
  const frame = frameDeliveryOf(c);
  frame?.retirePhysicalKeys?.();
  if (frame && (frame.guestPaused || frame.pauseRequested)) return;
  const deliver = () => deliverPack1VisibleBlur(c);
  if (frame) {
    if (!event) {
      (/** @type {any} */ (releasePack1KeysOnVisibleBlur)).turnQueued = true;
      Promise.resolve().then(() => { (/** @type {any} */ (releasePack1KeysOnVisibleBlur)).turnQueued = false; });
    }
    frame.input('key', deliver);
    return;
  }
  deliver();
}

/**
 * @param {any} gesture
 * @param {() => boolean} isLive
 * @param {(event: any) => any} point
 * @param {(entry: any, event: any) => void} release
 * @param {any} [source] host context
 * @returns {any}
 */
export function bindPackHostInput(gesture, isLive, point, release, source = null) {
  const c = lanePolicyContext(source) ?? FRAME_LANES.current()?.c ?? null;
  const doc = docOf(c);
  if (!doc) return null;
  /** @type {any} */
  let layout = null;
  const boundary = installHostGestureBoundary(/** @type {any} */ ({
    owner: doc, gesture,
    frame: frameDeliveryOf(c) ?? undefined,
    isLive, release,
    point: /** @param {any} event */ (event) => { layout?.sample(); return point(event); },
  }));
  const canvas = c?.dom?.canvas ?? hostState(c)?.dom?.canvas ?? null;
  layout = observeHostLayout(canvas, () => {
    // A changed visibility flag must not erase touches before HideNotify.
    boundary.flush();
  });
  // Capture protects focused DOM guest owners as well as canvas key routes.
  for (const type of ['keydown', 'keyup']) doc.addEventListener(type, /** @param {any} event */ (event) => {
    if (type === 'keydown') {
      const action = guestKeyAction(c, event, false);
      if (action === 'sound' || action === 'fullscreen') return;
    }
    if (isLive()) return;
    event.stopImmediatePropagation?.();
  }, true);
  if (c) inputBucket(c).pack1HostBoundary = boundary;
  return boundary;
}

/* ------------------------------------------------------------------ *
 * App visibility: HideNotify / ShowNotify ordering
 * ------------------------------------------------------------------ */

/**
 * @param {any} c
 * @returns {any}
 */
function nativeTimerOf(c) {
  const loop = frameLoopOf(c);
  if (typeof loop !== 'function') return null;
  return loop.nativeTimer ?? null;
}

/**
 * S21-01: a play() suspended across Hide never settles. Mark the attempt so
 * only it may be replaced by a later retry.
 * @param {any} c
 * @returns {void}
 */
function suspendHiddenAudio(c) {
  try {
    const owner = audioOwnerOf(c);
    if (owner && typeof owner.suspendNativeBgmPrepare === 'function') owner.suspendNativeBgmPrepare();
  } catch {
    /* expected: suspension mark is best-effort */
  }
}

/**
 * Bank in-game clocks at the Hide request while the frame is busy.
 * S21-02: native GameFrame_HideNotify 0x3d768 samples playtime/timer at Hide
 * request (0x3d774/0x3d780, banked inside PlaytimePause 0x3d714..0x3d738 /
 * TimerPause 0x3d10c..0x3d128) without waiting behind an async load.
 * @param {any} c
 * @param {any} delivery
 * @returns {void}
 */
function bankHideClocks(c, delivery) {
  if (packIdOf(c) !== 1 || !delivery?.busy || screenOf(c) !== 'game') return;
  try {
    callLane(c, 'pauseTimerForAppHide');
  } catch {
    /* expected: hide boundary never fails */
  }
}

/**
 * S21-01: native input holds midas_mutex, so a queued HideNotify cannot run
 * behind the held frame; mark the hold suspended for the Show wake.
 * @param {any} c
 * @returns {void}
 */
function suspendNativeInputHold(c) {
  const loop = frameLoopOf(c);
  if (typeof loop === 'function' && loop.nativeInputHold) loop.nativeInputHold.suspended = true;
}

/**
 * Hide the app. `onHideDelivered` runs inside the delivered HideNotify,
 * i.e. after the pause's cancelActiveTouches UP(20)s (queued before the
 * pause lambda, DEX 0x3d1b4..0x3d1ca), exactly where MiniGame_HideNotify
 * 0x53b50 runs in the guest's own frame HideNotify.
 * pauseGuestForActivity 0x3d1a4: activityPauseRequested is set before any
 * blocked guest callback / queued key can finish; lambda$queueKey$2 0x3cea8
 * drops waiting keys. Queue HideNotify while preserving nativeInputHold so
 * Hide/Show completion and the first Show timer reservation are deferred
 * until the in-progress input/music callback completes.
 * pauseGuestForActivity 0x3d1a4 sets activityPauseRequested before Hide and
 * lambda$queueKey$2 0x3cea8 drops every queued key while guestPaused, so a
 * physical key released in another window can never be matched afterwards.
 * @param {(() => void) | null} [onHideDelivered]
 * @param {any} [source] host context
 * @returns {void}
 */
export function onAppHidden(onHideDelivered = null, source = null) {
  const c = lanePolicyContext(source) ?? FRAME_LANES.current()?.c ?? null;
  const delivery = frameDeliveryOf(c);
  if (delivery?.retirePhysicalKeys) delivery.retirePhysicalKeys();
  if (delivery && delivery.delivering !== 'hide') {
    delivery.notify(true, () => onAppHidden(onHideDelivered, c));
    bankHideClocks(c, delivery);
    suspendNativeInputHold(c);
    suspendHiddenAudio(c);
    return;
  }
  const chrome = chromeBucket(c);
  if (appHiddenOf(c)) {
    // A second hide has no delivered HideNotify of its own; run the guest
    // hide now so a mini owner can never stay active behind the flag.
    if (typeof onHideDelivered === 'function') {
      try { onHideDelivered(); } catch { /* expected: hide boundary never fails */ }
    }
    return;
  }
  chrome.appHidden = true;
  if (typeof onHideDelivered === 'function') {
    try { onHideDelivered(); } catch { /* expected: hide boundary never fails */ }
  }
  const timer = nativeTimerOf(c);
  if (timer) {
    delete timer.scheduledShowTick;
    delete timer.showAdmission;
  }
  callLane(c, 'pauseTimerForAppHide');
}

/**
 * S21-01: wake a Hide-suspended preparation before queueing Show, as
 * media-only work. The original hold stays active until the replacement
 * settles; no queued guest input is delivered here.
 * @param {any} c
 * @returns {void}
 */
function wakeSuspendedShowAudio(c) {
  try {
    const owner = audioOwnerOf(c);
    const ownerSuspended = owner && typeof owner.nativeBgmPrepareSuspended === 'function'
      && owner.nativeBgmPrepareSuspended();
    const loop = frameLoopOf(c);
    const holdSuspended = typeof loop === 'function' && loop?.nativeInputHold?.suspended === true;
    if (!ownerSuspended && !holdSuspended) return;
    const ensureTrack = laneApi(c, 'ensureTrack');
    const desiredTrackKey = laneApi(c, 'desiredTrackKey');
    if (!ensureTrack || !desiredTrackKey) return;
    const snap = typeof owner?.snapshot === 'function' ? owner.snapshot() : null;
    const token = requestOf(c);
    if (callLane(c, 'isOptionsAudioHeld') !== true) {
      const key = snap?.bgmKey && snap.bgmKey !== 'stop' ? snap.bgmKey : desiredTrackKey();
      ensureTrack(key, token, { retry: true });
    } else if ((ownerSuspended || snap?.pending === true) && snap?.bgmKey && snap.bgmKey !== 'stop') {
      // S16-01: timerCB 0x568c8 runs CheckPlayBGM unconditionally, including
      // after OptionMenu_KeyPressed 0x5b2b0 -> SM_StopSound retained _pBgmClip.
      // Wake an already-suspended preparation even while Options owns audio.
      ensureTrack(snap.bgmKey, token, { retry: true });
    }
  } catch {
    /* expected: visibility wake is best-effort */
  }
}

/**
 * `gameTouchClock` with the app.js Date.now fallback (fractional allowed).
 * @param {any} c
 * @returns {number}
 */
function gameClockNow(c) {
  const clock = laneApi(c, 'gameTouchClock');
  if (clock) {
    try {
      const value = Number(clock());
      if (Number.isFinite(value)) return value;
    } catch {
      /* expected: a detached clock seam may reject a probe */
    }
  }
  return rop1WallNow(c);
}

/**
 * Approved ROP1-B19/B68/B76/B79: preserve the returning owner's cadence.
 * The native MyTimer_setTimer 0x56848 tails into MyTimer_setFrameRateMenu
 * 0x56760 (r0=0x14) and overwrites every owner with 20 fps; the port keeps
 * the hidden owner's selected period. When none of the four is enabled the
 * native overwrite runs and zero patch events are emitted.
 * @param {any} c
 * @param {any} timer
 * @returns {void}
 */
function applyShowCadence(c, timer) {
  const ids = ['ROP1-B19', 'ROP1-B68', 'ROP1-B76', 'ROP1-B79'];
  if (!anyPatchOn(c, ids)) {
    timer.period = MENU_CADENCE_MS;
    return;
  }
  // Approved ROP1-B19 (S06-06): splash/title/loading and open notebook keep 50ms; gameplay keeps the live owner period.
  // Approved ROP1-B68 (S18-03, S21-02, S06-06, S19-09): MyTimer_setTimer 0x56848
  // tails into MyTimer_setFrameRateMenu 0x56760 (r0=0x14) and overwrites every
  // owner with 20fps. Keep the period the owner already runs; only a timer this
  // Show had to create is armed from the selected owner state.
  // Approved ROP1-B76 (S19-09): the APK overwrites the active rate with 50ms on resume; the port preserves the returning owner's selected period.
  // Approved ROP1-B79 (S21-02): APK Show forces 50ms; retain the current owner's selected period.
  const screen = screenOf(c);
  const session = sessionOf(c);
  const menuCadence = screen !== 'game' || nativeMenuIsOpen(c)
    || (session?.pendingLoader?.kind === 6
      && (session.pendingLoader.reason === 'new-game' || session.pendingLoader.reason === 'checkpoint-load'));
  if (typeof timer.period !== 'number') {
    timer.period = menuCadence ? MENU_CADENCE_MS : gameTickMsOf(c);
  }
  fireEachPatch(c, ids, 'MainFrame_ShowNotify:preserve-cadence', { period: timer.period });
}

/**
 * MyTimer_setTimer 0x56818 re-arms one 30 ms callback on Show. A timer this
 * Show had to create is armed from the selected owner state; an existing
 * reservation keeps its own deadline.
 * @param {any} c
 * @returns {boolean}
 */
function scheduleShowTimer(c) {
  const loop = frameLoopOf(c);
  if (typeof loop !== 'function') return false;
  const timer = loop.nativeTimer ??= { epoch: 0, busy: false };
  const hasReservation = timer.scheduledShowTick !== undefined
    || (timer.showAdmission === true && typeof timer.deadline === 'number');
  if (hasReservation) {
    delete timer.scheduledShowTick;
    return true;
  }
  const schedNow = gameClockNow(c);
  timer.epoch += 1;
  timer.deadline = schedNow + TIMER_WORK_FLOOR_MS;
  timer.showAdmission = true;
  applyShowCadence(c, timer);
  const screen = screenOf(c);
  if (screen === 'splash') {
    // MainFrame_ShowNotify 0x4e264 -> MyTimer_setTimer: first callback in30ms.
    timersBucket(c).lastSplashTick = schedNow - 20;
  } else if (screen === 'title') {
    // MainFrame_ShowNotify 0x4e234 re-arms MyTimer_setTimer 0x56818
    // once: its first due delay is 30 ms, then the menu period is 50 ms.
    // Keep that deadline instead of dropping the first visible title RAF.
    timersBucket(c).lastTick = schedNow + TIMER_WORK_FLOOR_MS - TITLE_CADENCE_MS;
  } else if (screen !== 'game') {
    timersBucket(c).lastTick = 0;
  }
  return true;
}

/**
 * Non-pack1 (and no-loop) Show anchors: splash restarts 20 ms into the native
 * 30 ms callback, title keeps its first visible deadline, anything else
 * re-anchors the legacy pack tick.
 * @param {any} c
 * @returns {void}
 */
function scheduleLegacyShowAnchors(c) {
  const timers = timersBucket(c);
  const now = monotonicNow(c);
  if (packIdOf(c) === 1 && screenOf(c) === 'splash') {
    // MainFrame_ShowNotify 0x4e264 -> MyTimer_setTimer: first callback in30ms.
    timers.lastSplashTick = now - 20;
  } else if (packIdOf(c) === 1 && screenOf(c) === 'title') {
    // MainFrame_ShowNotify 0x4e234 re-arms MyTimer_setTimer 0x56818
    // once: its first due delay is 30 ms, then the menu period is 50 ms.
    // Keep that deadline instead of dropping the first visible title RAF.
    timers.lastTick = now + TIMER_WORK_FLOOR_MS - TITLE_CADENCE_MS;
  } else if (packIdOf(c) !== 1 || screenOf(c) !== 'game') {
    timers.lastTick = 0;
  }
}

/**
 * Document/window Show path. Approved ROP1-B106 (S22-V01, round 9): the APK
 * deletes and NULL-recreates the LCD GL texture across pause/resume (0x65534 /
 * 0x65580 -> 0x69f64) and draws it before the 30ms Show timer uploads; the
 * port preserves the presented LCD texture and lastFrame across hide/show.
 * @param {(() => void) | null} [onShowDelivered]
 * @param {any} [source] host context
 * @returns {void}
 */
export function onAppVisible(onShowDelivered = null, source = null) {
  // Approved ROP1-B106 (S22-V01, round 9): the APK deletes and NULL-recreates the LCD GL texture across pause/resume (0x65534 / 0x65580 -> 0x69f64) and draws it before the 30ms Show timer uploads; the port preserves the presented LCD texture and lastFrame across hide/show.
  const c = lanePolicyContext(source) ?? FRAME_LANES.current()?.c ?? null;
  const delivery = frameDeliveryOf(c);
  if (delivery && delivery.delivering !== 'show') {
    wakeSuspendedShowAudio(c);
    delivery.notify(false, () => onAppVisible(onShowDelivered, c));
    return;
  }
  if (!appHiddenOf(c)) {
    if (typeof onShowDelivered === 'function') {
      try { onShowDelivered(); } catch { /* expected: show boundary never fails */ }
    }
    return;
  }
  chromeBucket(c).appHidden = false;
  if (typeof onShowDelivered === 'function') {
    try { onShowDelivered(); } catch { /* expected: show boundary never fails */ }
  }
  if (packIdOf(c) === 1) firePatch(c, 'ROP1-B106', 'MainFrame_ShowNotify:preserve-lcd');
  const timers = timersBucket(c);
  if (packIdOf(c) !== 1) timers.lastPlaytimeTick = 0;
  if (packIdOf(c) === 1 || screenOf(c) === 'game') callLane(c, 'resumeTimerAfterAppShow');
  if (packIdOf(c) === 1 && typeof frameLoopOf(c) === 'function') {
    scheduleShowTimer(c);
    return;
  }
  scheduleLegacyShowAnchors(c);
}

/**
 * @param {any} [source] host context
 * @returns {boolean}
 */
export function isAppHidden(source = null) {
  const c = lanePolicyContext(source) ?? FRAME_LANES.current()?.c ?? null;
  return appHiddenOf(c);
}

/* ------------------------------------------------------------------ *
 * Native timer, playtime sampling and the poll lattice
 * ------------------------------------------------------------------ */

/**
 * @param {any} timer
 * @returns {void}
 */
function clearPollHistory(timer) {
  timer.polls = [];
  timer.dts = [];
  timer.pollMs = 0;
  timer.s18LowRun = 0;
}

/**
 * @param {any} timer
 * @returns {void}
 */
function clearLowPending(timer) {
  timer.s18LowPendingGap = null;
  timer.s18LowPendingHalf = false;
  timer.s18LowConfirmed = false;
}

/**
 * @param {any} timer
 * @returns {void}
 */
function resetTimerPacing(timer) {
  clearPollHistory(timer);
  clearLowPending(timer);
  timer.gridDeadline = null;
  timer.floorDeadline = null;
  timer.floorPeriod = null;
  timer.paceDeadline = null;
  timer.b266Pace = false;
  timer.pacePeriod = null;
  timer.lastAdmittedStart = null;
}

/**
 * First pack-1 frame installs the native timer from the current owner state.
 * @param {any} c
 * @returns {any}
 */
function ensureNativeTimer(c) {
  const loop = frameLoopOf(c);
  if (typeof loop !== 'function') return null;
  const session = sessionOf(c);
  return loop.nativeTimer ??= {
    period: screenOf(c) === 'game' && !nativeMenuIsOpen(c)
      && !(session?.pendingLoader?.kind === 6
        && session.pendingLoader.reason === 'new-game') ? gameTickMsOf(c) : MENU_CADENCE_MS,
    deadline: null, busy: false, epoch: 0,
  };
}

/**
 * Approved ROP1-B70 (S18-08, S21-23) / ROP1-B83 (S21-23): APK playtime uses
 * signed wall deltas; the port samples one monotonic clock and excludes
 * negative elapsed time. Strict-original adds the signed wall-clock delta.
 * @param {any} c
 * @returns {void}
 */
function samplePlaytime(c) {
  const loop = frameLoopOf(c);
  const session = sessionOf(c);
  if (typeof loop !== 'function' || !session) return;
  const timer = loop.nativeTimer;
  const playing = typeof timer?.period === 'number';
  if (!playing) return;
  const wall = playtimeWallClock(c);
  const timers = timersBucket(c);
  if (loop.playtimeSession !== session) {
    loop.playtimeSession = session;
    loop.wallPlaytimeSampled = timers.lastPlaytimeTick !== 0;
  }
  const waitingForStart = session.pendingLoader?.kind === 6 && session.pendingLoader.reason === 'new-game';
  if (!waitingForStart && timers.retainedNativePlaytimePaused === false && loop.wallPlaytimeSampled) {
    // Approved ROP1-B70 (S18-08, S21-23): APK playtime uses signed wall deltas; use monotonic samples and exclude negative elapsed time.
    // Approved ROP1-B83 (S21-23): APK adds signed wall-clock elapsed; use monotonic playtime and exclude negative spans.
    timers.playtimeMs += anyPatchOn(c, ['ROP1-B70', 'ROP1-B83'])
      ? Math.max(0, wall - timers.lastPlaytimeTick)
      : wall - timers.lastPlaytimeTick;
    fireEachPatch(c, ['ROP1-B70', 'ROP1-B83'], 'frame-loop:playtime-sample', { wall });
  }
  loop.wallPlaytimeSampled = true;
  timers.lastPlaytimeTick = wall;
}

/**
 * S18-R27-01 bootstrap: learn low rAF cadences (30 Hz, throttled 20-25 Hz)
 * into the poll lattice so one-poll lateness is not classed as a stall.
 * @param {any} c
 * @param {any} timer
 * @param {number} pollDt
 * @param {boolean} gameSpeed
 * @returns {{ holdLow: boolean, confirmLow: boolean, confirmGap: number, confirmSecondGap: number | null }}
 */
function bridgeLowCadence(c, timer, pollDt, gameSpeed) {
  const none = { holdLow: false, confirmLow: false, confirmGap: 0, confirmSecondGap: null };
  const bootstrap = gameSpeed && timer.pollMs === 0 && timer.dts.length < 2;
  if (!bootstrap) {
    clearLowPending(timer);
    return none;
  }
  const curLarge = pollDt >= 27 && pollDt <= 55;
  const curSyncLarge = pollDt >= 56 && pollDt <= 110;
  const pendingGap = timer.s18LowPendingGap;
  if (curLarge && timer.s18LowConfirmed === true) return none;
  if (curLarge && typeof pendingGap === 'number' && timer.s18LowPendingHalf !== true) {
    timer.s18LowPendingGap = null;
    timer.s18LowPendingHalf = false;
    timer.s18LowConfirmed = true;
    return { ...none, confirmLow: true, confirmGap: pendingGap };
  }
  if (curLarge && typeof pendingGap === 'number' && timer.s18LowPendingHalf === true) {
    if (Math.abs(pendingGap - pollDt) <= 4) {
      timer.s18LowPendingGap = null;
      timer.s18LowPendingHalf = false;
      timer.s18LowConfirmed = true;
      return { ...none, confirmLow: true, confirmGap: pendingGap };
    }
    timer.s18LowPendingGap = pollDt;
    timer.s18LowPendingHalf = false;
    timer.s18LowConfirmed = false;
    return { ...none, holdLow: true };
  }
  if (curLarge) {
    timer.s18LowPendingGap = pollDt;
    timer.s18LowPendingHalf = false;
    timer.s18LowConfirmed = false;
    return { ...none, holdLow: true };
  }
  if (curSyncLarge && typeof pendingGap === 'number' && timer.s18LowPendingHalf !== true) {
    if (Math.abs(pollDt - 2 * pendingGap) <= 4) {
      timer.s18LowPendingGap = null;
      timer.s18LowPendingHalf = false;
      timer.s18LowConfirmed = true;
      return { ...none, confirmLow: true, confirmGap: pendingGap, confirmSecondGap: pollDt - pendingGap };
    }
    clearLowPending(timer);
    return none;
  }
  if (curSyncLarge) {
    timer.s18LowPendingGap = pollDt / 2;
    timer.s18LowPendingHalf = true;
    timer.s18LowConfirmed = false;
    return { ...none, holdLow: true };
  }
  clearLowPending(timer);
  firePatch(c, 'ROP1-B111', 'frame-loop:poll-lattice-reset', { pollDt });
  return none;
}

/**
 * @param {any} c
 * @param {any} timer
 * @param {number} now
 * @param {number} pollDt
 * @param {boolean} forceMedian
 * @returns {void}
 */
function samplePoll(c, timer, now, pollDt, forceMedian) {
  timer.polls.push(now);
  if (timer.polls.length > 3) timer.polls.shift();
  timer.dts.push(pollDt);
  if (timer.dts.length > 3) timer.dts.shift();
  if (timer.dts.length === 2) {
    timer.pollMs = (timer.dts[0] + timer.dts[1]) * 0.5;
    return;
  }
  const [a, b, d] = timer.dts;
  const med = a + b + d - Math.min(a, b, d) - Math.max(a, b, d);
  timer.pollMs = timer.pollMs > 0 && !forceMedian ? timer.pollMs * 0.85 + med * 0.15 : med;
  firePatch(c, 'ROP1-B133', 'frame-loop:poll-lattice', { pollMs: timer.pollMs });
}

/**
 * @param {any} c
 * @param {any} timer
 * @param {number} now
 * @param {number} pollDt
 * @param {{ confirmGap: number, confirmSecondGap: number | null }} bridge
 * @returns {void}
 */
function confirmPoll(c, timer, now, pollDt, bridge) {
  timer.polls.push(now);
  if (timer.polls.length > 3) timer.polls.shift();
  timer.dts.push(bridge.confirmGap, bridge.confirmSecondGap !== null ? bridge.confirmSecondGap : pollDt);
  if (timer.dts.length > 3) timer.dts = timer.dts.slice(-3);
  if (timer.dts.length === 2) {
    timer.pollMs = (timer.dts[0] + timer.dts[1]) * 0.5;
  } else {
    const [a, b, d] = timer.dts;
    const med = a + b + d - Math.min(a, b, d) - Math.max(a, b, d);
    timer.pollMs = timer.pollMs > 0 ? timer.pollMs * 0.85 + med * 0.15 : med;
  }
  firePatch(c, 'ROP1-B133', 'frame-loop:poll-lattice-confirm', { pollMs: timer.pollMs });
}

/**
 * @param {any} c
 * @param {any} timer
 * @param {number} now
 * @param {number} pollDt
 * @param {number} resetAt
 * @param {number} sampleHi
 * @returns {void}
 */
function windowPoll(c, timer, now, pollDt, resetAt, sampleHi) {
  if (pollDt < 0 || pollDt >= resetAt || (pollDt > sampleHi && timer.dts.length < 2)) {
    timer.polls = [now];
    timer.dts = [];
    timer.pollMs = 0;
    timer.s18LowRun = 0;
    clearLowPending(timer);
    return;
  }
  if (pollDt >= 4 && pollDt <= sampleHi) {
    samplePoll(c, timer, now, pollDt, false);
    return;
  }
  if (pollDt >= 1 && pollDt < 4 && timer.dts.length >= 2) {
    samplePoll(c, timer, now, pollDt, true);
    return;
  }
  if (pollDt > sampleHi && pollDt < resetAt && timer.dts.length >= 2) {
    // S18-R27-01: keep the established lattice across a missed-vsync gap.
    timer.polls = [now];
    firePatch(c, 'ROP1-B133', 'frame-loop:poll-lattice-keep', { pollDt });
    return;
  }
  if (timer.polls.length === 0) timer.polls = [now];
}

/**
 * @param {any} timer
 * @param {number} epoch
 * @returns {boolean}
 */
function pollStateFresh(timer, epoch) {
  return Array.isArray(timer.polls) && Array.isArray(timer.dts) && timer.pollEpoch === epoch;
}

/**
 * TimerLoop's poll lattice (S18-R27-01). A learned low cadence keeps one-poll
 * lateness from being treated as a stall; base 50 Hz+ cadences keep exactly
 * the original windows.
 * @param {any} c
 * @param {any} timer
 * @param {number} now
 * @param {number} epoch
 * @returns {void}
 */
function pollTimerLattice(c, timer, now, epoch) {
  if (appHiddenOf(c)) {
    resetTimerPacing(timer);
    return;
  }
  if (!pollStateFresh(timer, epoch)) {
    resetTimerPacing(timer);
    timer.pollEpoch = epoch;
  }
  const gameSpeed = timer.period === 45 || timer.period === 55 || timer.period === 71;
  // S18-R27-01 round 3: a low-cadence lattice learned by a game-speed owner
  // must not leak into a non-game-speed owner (notebook/title period 50
  // installed by commitNativeMenuOpen / backToTitle with no epoch change).
  if (!gameSpeed && timer.pollMs > 26) {
    clearPollHistory(timer);
    clearLowPending(timer);
  }
  const prevPoll = timer.polls.length > 0 ? timer.polls[timer.polls.length - 1] : null;
  const pollDt = prevPoll !== null ? now - prevPoll : -1;
  const useNewLattice = gameSpeed && (timer.pollMs > 26 || (timer.pollMs === 0 && timer.dts.length < 2));
  const resetAt = useNewLattice ? 100 : 45;
  const sampleHi = useNewLattice ? 55 : 26;
  // S18-R27-01 round 3 (a): a mid-session drop to a low cadence leaves an
  // established high-cadence lattice; after three 27-55 ms gaps re-learn.
  if (gameSpeed && timer.pollMs <= 26 && timer.dts.length >= 2 && pollDt >= 27 && pollDt <= 55) {
    timer.s18LowRun = (timer.s18LowRun || 0) + 1;
  } else {
    timer.s18LowRun = 0;
  }
  const staleReset = timer.s18LowRun >= 3;
  if (staleReset) timer.s18LowRun = 0;
  const bridge = bridgeLowCadence(c, timer, pollDt, gameSpeed);
  if (staleReset || bridge.holdLow) {
    timer.polls = [now];
    timer.dts = [];
    timer.pollMs = 0;
    timer.s18LowRun = 0;
    return;
  }
  if (bridge.confirmLow) {
    confirmPoll(c, timer, now, pollDt, bridge);
    return;
  }
  windowPoll(c, timer, now, pollDt, resetAt, sampleHi);
}

/* ------------------------------------------------------------------ *
 * MIDAS timer admission / re-arm (frame pacing engine)
 * ------------------------------------------------------------------ */

/**
 * One frame transaction's captured scheduling seam.
 * @param {any} timer
 * @param {number} now
 * @returns {any}
 */
function createFrameContext(timer, now) {
  return {
    timer,
    now,
    started: false,
    callbackStart: now,
    epoch: timer?.epoch,
    busyFrame: undefined,
    paintWork: undefined,
    prevDeadline: null,
    prevPaceDeadline: null,
    prevPaceSamePeriod: false,
    admittedPeriod: null,
    wasShowAdmission: false,
    admittedHasLattice: false,
    admittedVsyncCenter: now,
    admittedPollMs: 0,
    deferredRankingConnect: null,
    nativePack1: false,
    bgmOwner: null,
  };
}

/**
 * Half-poll tolerance for a steady period-50 owner (ROP1-B133 grid).
 * @param {any} timer
 * @param {any} f
 * @param {number} period
 * @param {boolean} earlyAdmit
 * @param {boolean} floorClamped
 * @param {number} halfPollTol
 * @returns {number}
 */
function admissionJitter(timer, f, period, earlyAdmit, floorClamped, halfPollTol) {
  if (earlyAdmit || period !== 50 || timer.period !== 50 || floorClamped || halfPollTol <= 0) return 0;
  const freshStamp = typeof timer.lastAdmittedStart !== 'number' || timer.lastAdmittedEpoch !== f.epoch;
  if (freshStamp || f.now < timer.lastAdmittedStart || f.now - timer.lastAdmittedStart >= 50 - halfPollTol) {
    return halfPollTol;
  }
  return 0;
}

/**
 * Approved ROP1-B111 (S18-02, round 9) / Approved ROP1-B133 (S21-V01, round 14): the APK early-admitted (now + 10 > due) giving 41.7-44.4 ms steps on high-refresh displays; gameplay speeds wait for now >= deadline, while steady period-50 owners admit within half of the observed rAF interval on a vsync-centered 50 ms boundary grid so 20 fps stays steady on every display without 60 Hz phase-edge hitches.
 * S21-01 / S19-V01: MIDASKernelManager::timerLoop 0x6913c..0x69224 admits floor-clamped re-arms at now + 10 > due (strict).
 * S21-01 (round 17): the armed alarm keeps that admission after MyTimer_setFrameRateDefault 0x56740 changes the owner period (0x566e8/0x56710 stores only _mTimer+8; timerLoop never reads a period), so a floor-clamped deadline is admitted early whatever period armed it.
 * @param {any} c
 * @param {any} f
 * @param {number} period
 * @returns {{ wait: boolean, hasLattice: boolean }}
 */
function pacedAdmission(c, f, period) {
  const timer = f.timer;
  const epoch = f.epoch;
  const floorClamped = timer.floorDeadline === timer.deadline && timer.gridEpoch === epoch;
  const earlyAdmit = timer.showAdmission === true || (floorClamped && period === timer.period);
  const hasPollLattice = Array.isArray(timer.dts) && timer.dts.length >= 2 && timer.pollMs >= 3.5;
  const halfPollTol = hasPollLattice ? Math.min(8.5, timer.pollMs * 0.5) : 0;
  const jitterTol = admissionJitter(timer, f, period, earlyAdmit, floorClamped, halfPollTol);
  // Approved ROP1-B266 (S18-01, round 25): APK MyTimer_setTimerAfterPaint 0x56778 arms completion+max(30,period-work) and timerLoop 0x6913c admits floor frames at now+10>due, so slow frames run faster; true-floor re-arms carry a pace boundary (prevPace+max(period,work+30)) on the ROP1-B133 grid and wait for it (now >= paceDeadline, no look-ahead), keeping the mean at max(period,work+30) without starting before work end+20. A period-50 pace chain is also carried through an off-grid normal frame (pace=prevPace+50), so isolated floors average mean(max(50,work+30)) instead of dropping their debt.
  const paceWait = floorClamped && timer.b266Pace === true && typeof timer.paceDeadline === 'number'
    && timer.pacePeriod === period && period === timer.period && f.now < timer.paceDeadline;
  // MIDASKernelManager::timerLoop0x6913c..0x69224: equality still waits.
  if (timer.busy || frameDeliveryOf(c)?.busy) return { wait: true, hasLattice: hasPollLattice };
  if (earlyAdmit ? f.now + TIMER_LOOKAHEAD_MS <= timer.deadline : f.now + jitterTol < timer.deadline) {
    return { wait: true, hasLattice: hasPollLattice };
  }
  if (paceWait) return { wait: true, hasLattice: hasPollLattice };
  return { wait: false, hasLattice: hasPollLattice };
}

/**
 * Native TimerLoop branch: admit once the 10 ms look-ahead reaches the due
 * deadline; no lattice jitter and no pace boundary.
 * @param {any} c
 * @param {any} f
 * @returns {{ wait: boolean, hasLattice: boolean }}
 */
function nativeAdmission(c, f) {
  if (f.timer.busy || frameDeliveryOf(c)?.busy) return { wait: true, hasLattice: false };
  if (f.now + TIMER_LOOKAHEAD_MS <= f.timer.deadline) return { wait: true, hasLattice: false };
  return { wait: false, hasLattice: false };
}

/**
 * @param {any} timer
 * @param {number} anchor
 * @param {number} period
 * @returns {void}
 */
function prepareTimerDeadline(timer, anchor, period) {
  if (timer.deadline !== null) return;
  timer.deadline = anchor + period;
  timer.showAdmission = false;
  timer.gridDeadline = null;
  timer.floorDeadline = null;
  timer.floorPeriod = null;
  timer.paceDeadline = null;
  timer.b266Pace = false;
  timer.pacePeriod = null;
  if (timer.orderSeq) timer.order = timer.orderSeq.next();
}

/**
 * LoadFrame's Null Show leaves audio to this Process (0x56894), which can
 * free/select a different clip before Render/checker.
 * @param {any} c
 * @returns {void}
 */
function resumeLoaderBgmAtAdmission(c) {
  const loop = frameLoopOf(c);
  if (typeof loop !== 'function') return;
  const resumeBgm = loop.nativeBgmResume;
  if (resumeBgm?.wait !== 'loader' || resumeBgm.session !== sessionOf(c)
    || resumeBgm.request !== requestOf(c) || c?.gate?.isCurrent?.(requestOf(c)) !== true) return;
  loop.nativeBgmResume = null;
  audioOwnerOf(c)?.finishBgmRender?.(resumeBgm.intent);
}

/**
 * timerCB0x56874 owns one Process/Render/flush/audio transaction. The
 * deadline belongs to that transaction, even when Render changes owners.
 * @param {any} c
 * @param {any} f
 * @param {number} anchor
 * @param {number} period
 * @returns {boolean}
 */
function admitFrame(c, f, anchor, period) {
  const timer = f.timer;
  if (!timer) return true;
  prepareTimerDeadline(timer, anchor, period);
  const pacing = anyPatchOn(c, ['ROP1-B111', 'ROP1-B133', 'ROP1-B266']);
  const admission = pacing ? pacedAdmission(c, f, period) : nativeAdmission(c, f);
  if (admission.wait) return false;
  f.prevDeadline = timer.deadline;
  f.prevPaceSamePeriod = typeof timer.paceDeadline === 'number' && timer.pacePeriod === timer.period;
  f.prevPaceDeadline = f.prevPaceSamePeriod ? timer.paceDeadline : timer.deadline;
  f.admittedPeriod = period;
  f.wasShowAdmission = timer.showAdmission === true;
  f.admittedHasLattice = admission.hasLattice;
  f.admittedPollMs = timer.pollMs || 0;
  f.admittedVsyncCenter = admission.hasLattice && Array.isArray(timer.polls) && timer.polls.length === 3
    ? Math.round((timer.polls[0] + timer.polls[1] + timer.polls[2]) / 3 + timer.pollMs)
    : f.now;
  timer.showAdmission = false;
  delete timer.scheduledShowTick;
  // timerCB 0x5687c/0x56890 samples its start after timerLoop's poll.
  f.callbackStart = frameClock(c);
  timer.busy = true;
  const owner = audioOwnerOf(c);
  screenBucket(c).nativeFramePrepareAtStart = owner && typeof owner.nativeBgmPrepareProgress === 'function'
    ? owner.nativeBgmPrepareProgress() : null;
  f.busyFrame = frameDeliveryOf(c)?.begin();
  f.started = true;
  resumeLoaderBgmAtAdmission(c);
  if (pacing) fireEachPatch(c, ['ROP1-B111', 'ROP1-B133', 'ROP1-B266'], 'timerLoop:admit', { period });
  return true;
}

/**
 * Re-arm state for one completed callback (patched pacing).
 * @param {any} f
 * @param {number} completed
 * @returns {any}
 */
function createRearmState(f, completed) {
  // S18-01 (round 25, review round 7): bound accumulated pace debt to one period.
  if (f.prevPaceSamePeriod && typeof f.prevPaceDeadline === 'number'
    && f.now - f.prevPaceDeadline > f.timer.period) {
    f.prevPaceDeadline = f.now - f.timer.period;
  }
  return {
    f,
    completed,
    timer: f.timer,
    onSteady50Grid: !f.wasShowAdmission && f.admittedPeriod === 50 && f.timer.period === 50
      && f.prevDeadline !== null && f.timer.gridDeadline === f.prevDeadline && f.timer.gridEpoch === f.epoch,
    ownRawDelayEarly: 0,
    scheduledStart: 0,
    rawDelay: 0,
    ownRawDelay: 0,
    p50Stalled: false,
    p50BoundaryClamped: false,
    delay: 0,
    non50BoundaryClamped: false,
    armNow: 0,
    paceBase: 0,
    stalled: false,
    workFloor: false,
    eff: 0,
    paceCarry50: false,
    paceBoundaryClamped: false,
    gridCandidate: 0,
    steadyGridDeadline: null,
  };
}

/**
 * @param {any} rear
 * @param {number} stallLimit
 * @returns {number}
 */
function paceChainStart(rear, stallLimit) {
  const f = rear.f;
  const same = f.prevPaceSamePeriod && !f.wasShowAdmission
    && f.admittedPeriod === rear.timer.period && f.now - f.prevDeadline <= stallLimit;
  if (!same || !(rear.ownRawDelayEarly < 30 || !rear.onSteady50Grid)) return NaN;
  return f.now < f.prevPaceDeadline ? f.prevPaceDeadline : f.prevPaceDeadline + (f.callbackStart - f.now);
}

/**
 * Approved ROP1-B111/B133 boundary pacing: the next intended boundary stays
 * one period after the previous intended boundary even when the completion
 * floor raised the armed deadline, so a clamped frame does not drag the 18/22
 * fps grid forward by its poll lateness.
 * @param {any} rear
 * @returns {void}
 */
function computeRearmStart(rear) {
  const { f, timer, completed } = rear;
  rear.ownRawDelayEarly = timer.period - (completed - f.callbackStart);
  if (f.wasShowAdmission || f.admittedPeriod !== timer.period || f.prevDeadline === null) {
    rear.scheduledStart = f.callbackStart;
    return;
  }
  if (timer.period !== 50) {
    const paceFrom = f.prevPaceDeadline === null ? f.prevDeadline : f.prevPaceDeadline;
    // Approved ROP1-B266 (S18-01, round 25): a TRUE native floor
    // (period - work < 30) now carries its intended boundary
    // (prevPace+max(period,work+30)), so it clamps like a
    // boundary correction instead of restarting at the early start.
    // The boundary belongs to this owner only when the armed
    // deadline came from the same period; MyTimer_setFrameRate
    // 0x566e8 can change the owner between the arm and the callback
    // (0x56710 stores only the period), and that old alarm is not a
    // pace boundary for the new period. Approved ROP1-B266
    // (S18-01, round 25): a true-floor re-arm stores the intended
    // boundary instead of the deadline.
    rear.scheduledStart = f.now < paceFrom && f.prevPaceSamePeriod && f.prevPaceDeadline !== f.prevDeadline
      ? paceFrom : f.callbackStart - Math.max(0, f.now - paceFrom);
    return;
  }
  const stallLimit = Math.max(f.admittedPollMs * 1.5, 25);
  const paceStart = paceChainStart(rear, stallLimit);
  if (Number.isFinite(paceStart)) {
    rear.scheduledStart = paceStart;
    return;
  }
  if (f.now - f.prevDeadline > stallLimit) {
    rear.scheduledStart = f.prevDeadline + (f.callbackStart - f.now);
    return;
  }
  if (!rear.onSteady50Grid && f.admittedHasLattice) {
    rear.scheduledStart = f.admittedVsyncCenter + (f.callbackStart - f.now);
    return;
  }
  if (!rear.onSteady50Grid && f.now < f.prevDeadline) {
    rear.scheduledStart = f.callbackStart;
    return;
  }
  rear.scheduledStart = f.prevDeadline + (f.callbackStart - f.now);
}

/**
 * @param {any} rear
 * @param {boolean} p50Stalled
 * @returns {boolean}
 */
function p50BoundaryOnly(rear, p50Stalled) {
  const { f, timer } = rear;
  if (!(timer.period === 50 && rear.ownRawDelay >= 30 && rear.rawDelay < 30)) return false;
  if (rear.onSteady50Grid) return !p50Stalled;
  const late = f.prevDeadline !== null
    && f.now - f.prevDeadline > Math.max(f.admittedPollMs * 1.5, timer.period);
  return !f.admittedHasLattice && !f.prevPaceSamePeriod && !late
    && !f.wasShowAdmission && f.admittedPeriod === timer.period;
}

/**
 * S18-R32-04: MyTimer_setTimerAfterPaint 0x567dc..0x567e8 clamps delay to 30
 * only when the owner's own period - work is < 30, on every grid; a
 * boundary-only clamp keeps the grid boundary.
 * @param {any} rear
 * @returns {{ delay: number, non50BoundaryClamped: boolean, p50Stalled: boolean, p50BoundaryClamped: boolean }}
 */
function computeRearmDelay(rear) {
  const { f, timer, completed } = rear;
  rear.rawDelay = timer.period - (completed - rear.scheduledStart);
  rear.ownRawDelay = timer.period - (completed - f.callbackStart);
  const p50Stalled = timer.period === 50 && !f.wasShowAdmission && f.admittedPeriod === timer.period
    && f.prevDeadline !== null
    && (f.now - f.prevDeadline > Math.max(f.admittedPollMs * 1.5, 25) || rear.rawDelay <= 0);
  const p50BoundaryClamped = p50BoundaryOnly(rear, p50Stalled);
  // S18-01: MyTimer_setTimerAfterPaint 0x56794..0x567e8 computes the
  // native delay from the actual callback start, so when own
  // period - work is still >= 30 the 30 ms floor is not limiting.
  // If the approved ROP1-B133 grid correction alone pushes rawDelay
  // under 30, keep the next grid boundary as the deadline (no early
  // floor admission, no grid restart) so 20 fps stays 20 fps.
  if (timer.period === 50) {
    rear.delay = Math.max(TIMER_WORK_FLOOR_MS, rear.rawDelay);
    return { delay: rear.delay, non50BoundaryClamped: false, p50Stalled, p50BoundaryClamped };
  }
  const stallLimit = Math.max(f.admittedPollMs * 1.5, 25);
  const s18LowOverrun = (f.admittedPeriod === 45 || f.admittedPeriod === 55 || f.admittedPeriod === 71)
    && f.admittedPollMs > 26;
  const s18RawStalled = s18LowOverrun ? rear.rawDelay <= -f.admittedPollMs : rear.rawDelay <= 0;
  const non50Stalled = !f.wasShowAdmission && f.admittedPeriod === timer.period && f.prevDeadline !== null
    && (f.now - f.prevDeadline > stallLimit || s18RawStalled);
  rear.delay = rear.ownRawDelay < 30 ? TIMER_WORK_FLOOR_MS : Math.max(TIMER_WORK_FLOOR_MS, rear.rawDelay);
  const non50BoundaryClamped = !non50Stalled && rear.ownRawDelay >= 30 && rear.rawDelay < 30;
  return { delay: rear.delay, non50BoundaryClamped, p50Stalled, p50BoundaryClamped };
}

/**
 * @param {any} f
 * @param {number} scheduledStart
 * @returns {number}
 */
function rearmPaceBase(f, scheduledStart) {
  if (f.wasShowAdmission || f.admittedPeriod !== f.timer.period) return scheduledStart;
  if (typeof f.prevPaceDeadline === 'number') return f.prevPaceDeadline;
  if (typeof f.prevDeadline === 'number') return f.prevDeadline;
  return scheduledStart;
}

/**
 * Approved ROP1-B266 (S18-01, round 25): the pace chain carries floor-to-floor
 * (a period-50 true floor arms pace=prevPace+eff) and through an off-grid
 * normal frame (pace=prevPace+50), advancing scheduledStart/paceDeadline on
 * the 50 ms pace grid; once the frame is back on the steady 50 ms grid the
 * chain clears (pace=null) and the absolute grid resumes. A stall, a Show
 * admission, or a mid-callback period switch breaks the chain: the overdue
 * pace boundary is dropped instead of being advanced in the past (later
 * normal frames would otherwise burst at ~33 ms until it catches up) or
 * leaked across the switch.
 * @param {any} c
 * @param {any} rear
 * @returns {void}
 */
function computeRearmPace(c, rear) {
  const { f, timer, completed } = rear;
  // MC_knlSetTimer 0x62104 samples again after MyTimer computes delay.
  rear.armNow = frameClock(c);
  rear.paceBase = rearmPaceBase(f, rear.scheduledStart);
  rear.stalled = !f.wasShowAdmission && f.admittedPeriod === timer.period && f.prevDeadline !== null
    && f.now - f.prevDeadline > Math.max(f.admittedPollMs * 1.5, timer.period);
  rear.workFloor = rear.ownRawDelay < 30 && !rear.stalled;
  rear.eff = Math.max(timer.period, (completed - f.callbackStart) + 30);
  // Approved ROP1-B266 (S18-01, round 25): a period-50 frame that
  // is itself a true floor (own period-work < 30) keeps the pace
  // that armed it as its intended start, so a sustained floor run
  // advances prevPace+max(period,work+30) instead of re-centring on
  // the late vsync start. An off-grid normal frame following a
  // pace chain also keeps that pace grid (prevPace), so the next
  // boundary advances by 50 ms from the floor instead of
  // re-centring on the vsync and dropping the floor debt.
  rear.paceCarry50 = !rear.workFloor && timer.period === 50 && !rear.onSteady50Grid && f.prevPaceSamePeriod
    && !(f.prevDeadline !== null && f.now - f.prevDeadline > Math.max(f.admittedPollMs * 1.5, timer.period))
    && !f.wasShowAdmission && f.admittedPeriod === timer.period;
  // Approved ROP1-B266 (S18-01, round 25): the pace chain carries
  // floor-to-floor (a period-50 true floor arms pace=prevPace+eff)
  // and through an off-grid normal frame (pace=prevPace+50),
  // advancing scheduledStart/paceDeadline on the 50 ms pace grid;
  // once the frame is back on the steady 50 ms grid the chain
  // clears (pace=null) and the absolute grid resumes. A stall,
  // a Show admission, or a mid-callback period switch breaks the
  // chain: the overdue pace boundary is dropped instead of being
  // advanced in the past (later normal frames would otherwise
  // burst at ~33 ms until it catches up) or leaked across the
  // switch.
  rear.paceBoundaryClamped = rear.paceCarry50 && !f.admittedHasLattice
    && rear.ownRawDelay >= 30 && rear.rawDelay < 30;
  rear.gridCandidate = f.prevDeadline + timer.period;
}

/**
 * Approved ROP1-B133 (S21-V01): a steady period-50 grid is an absolute
 * deadline sequence. Only a real completion floor (or a one-shot
 * Show/lattice centering) may reschedule from armNow.
 * @param {any} rear
 * @returns {void}
 */
function computeRearmGrid(rear) {
  // Approved ROP1-B133 (S21-V01): a steady period-50 grid is an
  // absolute deadline sequence. Re-arming from the arm clock added
  // every poll/start/completion/arm sample offset (and the 2 ms
  // paint) to each boundary, so the grid drifted and re-crossed the
  // rAF lattice. Keep the grid; only a real completion floor (or a
  // one-shot Show/lattice centering) may reschedule from armNow.
  const timer = rear.timer;
  const gridCandidate = rear.gridCandidate;
  rear.steadyGridDeadline = timer.period === 50 && rear.onSteady50Grid && rear.rawDelay >= 30
    && gridCandidate >= rear.armNow + TIMER_WORK_FLOOR_MS
    && gridCandidate >= rear.completed + TIMER_WORK_FLOOR_MS
    && !rear.workFloor
    && !(rear.paceCarry50 && (rear.paceBase + timer.period) > gridCandidate)
    ? gridCandidate : null;
}

/**
 * @param {any} rear
 * @param {{ delay: number, non50BoundaryClamped: boolean, p50BoundaryClamped: boolean }} delayInfo
 * @returns {number}
 */
function rearmDeadline(rear, delayInfo) {
  const { timer } = rear;
  if (rear.steadyGridDeadline !== null) return rear.steadyGridDeadline;
  if (rear.paceBoundaryClamped || delayInfo.non50BoundaryClamped) return rear.paceBase + timer.period;
  if (delayInfo.p50BoundaryClamped) return rear.gridCandidate;
  return rear.armNow + delayInfo.delay;
}

/**
 * @param {any} rear
 * @param {{ non50BoundaryClamped: boolean }} delayInfo
 * @returns {number | null}
 */
function rearmPaceDeadline(rear, delayInfo) {
  const { timer } = rear;
  if (rear.workFloor) return rear.paceBase + rear.eff;
  if (rear.paceCarry50 || delayInfo.non50BoundaryClamped) return rear.paceBase + timer.period;
  if (timer.period === 50) return null;
  return timer.deadline;
}

/**
 * @param {any} rear
 * @param {{ non50BoundaryClamped: boolean, p50BoundaryClamped: boolean }} delayInfo
 * @returns {number | null}
 */
function rearmFloorDeadline(rear, delayInfo) {
  const { timer } = rear;
  const gridFloorRearm = timer.period === 50 && rear.onSteady50Grid && rear.rawDelay >= 30
    && rear.steadyGridDeadline === null;
  // Approved ROP1-B266 (S18-01, round 25): true 30 ms-floor re-arms carry the intended schedule (prevPace+max(period,work+30)) instead of refreshing the pace grid from the early start, so the mean stays at max(period,work+30) and every true floor waits for its pace boundary without look-ahead.
  // S18-01: a boundary-only clamp is not a native work floor, so it must not reopen timerLoop's early window. Approved ROP1-B266 (S18-01, round 25): a period-50 true floor is own period-work < 30 from the actual callback start (like non-50), so an early vsync-edge admission cannot hide it, and a grid-corrected completion clamp keeps the native early window (rawDelay < 30) unless it is a steady boundary clamp.
  const workFloorRearm = timer.period === 50
    ? (rear.ownRawDelay < 30 || (rear.rawDelay < 30 && !delayInfo.p50BoundaryClamped && !rear.paceBoundaryClamped))
    : rear.ownRawDelay < 30;
  return workFloorRearm || gridFloorRearm ? timer.deadline : null;
}

/**
 * @param {any} rear
 * @param {{ p50BoundaryClamped: boolean }} delayInfo
 * @returns {number | null}
 */
function rearmGridDeadline(rear, delayInfo) {
  const { f, timer } = rear;
  const paceBeyondGrid = rear.paceCarry50 && typeof timer.paceDeadline === 'number'
    && timer.paceDeadline > rear.gridCandidate;
  if (f.wasShowAdmission || timer.period !== 50 || rear.workFloor || paceBeyondGrid) return null;
  if (rear.onSteady50Grid) {
    return rear.steadyGridDeadline !== null || delayInfo.p50BoundaryClamped ? timer.deadline : null;
  }
  return rear.rawDelay >= 30 && f.admittedHasLattice ? timer.deadline : null;
}

/**
 * @param {any} c
 * @param {any} rear
 * @param {{ non50BoundaryClamped: boolean, p50BoundaryClamped: boolean }} delayInfo
 * @returns {void}
 */
function commitRearmFloorGrid(c, rear, delayInfo) {
  const { f, timer } = rear;
  timer.floorDeadline = rearmFloorDeadline(rear, delayInfo);
  timer.floorPeriod = timer.floorDeadline !== null ? timer.period : null;
  timer.gridDeadline = rearmGridDeadline(rear, delayInfo);
  timer.gridEpoch = f.epoch;
  timersBucket(c).lastTick = timer.deadline - timer.period;
  if (timer.orderSeq) timer.order = timer.orderSeq.next();
  if (rear.onSteady50Grid || delayInfo.p50BoundaryClamped || delayInfo.non50BoundaryClamped) {
    firePatch(c, 'ROP1-B133', 'MyTimer_setTimerAfterPaint:grid', { deadline: timer.deadline });
  }
  if (rear.workFloor || rear.paceCarry50) {
    firePatch(c, 'ROP1-B266', 'MyTimer_setTimerAfterPaint:pace', { paceDeadline: timer.paceDeadline });
  }
}

/**
 * @param {any} c
 * @param {any} rear
 * @param {{ delay: number, non50BoundaryClamped: boolean, p50BoundaryClamped: boolean }} delayInfo
 * @returns {void}
 */
function commitRearm(c, rear, delayInfo) {
  const { f, timer } = rear;
  timer.deadline = rearmDeadline(rear, delayInfo);
  timer.paceDeadline = rearmPaceDeadline(rear, delayInfo);
  timer.b266Pace = rear.workFloor || rear.paceCarry50;
  timer.pacePeriod = timer.period;
  timer.lastAdmittedStart = f.callbackStart;
  timer.lastAdmittedEpoch = f.epoch;
  commitRearmFloorGrid(c, rear, delayInfo);
}

/**
 * Approved ROP1-B111/B133 re-arm: the next intended boundary stays one period
 * after the previous intended boundary even when the completion floor raised
 * the armed deadline.
 * @param {any} c
 * @param {any} f
 * @param {number} completed
 * @returns {void}
 */
function patchedRearm(c, f, completed) {
  // Approved ROP1-B111 (S18-02, round 9) / Approved ROP1-B133 (S21-V01, round 14): the APK rearms from actual callback start so 18/22 fps collapse to 20 fps at 60 Hz and 50 ms runs fast on high-Hz monitors; period-50 centers its boundary grid on the observed vsync lattice and advances by 50 ms, while non-20 fps game speeds schedule from the due boundary, both keeping one late callback and the 30 ms work floor.
  const rear = createRearmState(f, completed);
  computeRearmStart(rear);
  const delayInfo = computeRearmDelay(rear);
  computeRearmPace(c, rear);
  computeRearmGrid(rear);
  commitRearm(c, rear, delayInfo);
}

/**
 * Native MyTimer_setTimerAfterPaint 0x567dc..0x567e8: delay is
 * max(30, period - work) from the actual callback start; no grid or pace.
 * @param {any} c
 * @param {any} f
 * @param {number} completed
 * @returns {void}
 */
function nativeRearm(c, f, completed) {
  const timer = f.timer;
  const armNow = frameClock(c);
  const work = completed - f.callbackStart;
  timer.deadline = armNow + Math.max(TIMER_WORK_FLOOR_MS, timer.period - work);
  timer.gridDeadline = null;
  timer.floorDeadline = null;
  timer.floorPeriod = null;
  timer.paceDeadline = null;
  timer.b266Pace = false;
  timer.pacePeriod = timer.period;
  timer.lastAdmittedStart = f.callbackStart;
  timer.lastAdmittedEpoch = f.epoch;
  timersBucket(c).lastTick = timer.deadline - timer.period;
  if (timer.orderSeq) timer.order = timer.orderSeq.next();
}

/**
 * A browser Show can arrive during async Render; native Show is delivered
 * only after that synchronous callback has finished.
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
function rearmAfterShow(c, f) {
  const timer = f.timer;
  const completed = frameClock(c);
  timer.deadline = Math.max(timer.deadline, completed + TIMER_WORK_FLOOR_MS);
  timer.showAdmission = true;
  timer.gridDeadline = null;
  timer.floorDeadline = null;
  timer.floorPeriod = null;
  timer.paceDeadline = null;
  timer.b266Pace = false;
  timer.pacePeriod = null;
  timersBucket(c).lastTick = timer.deadline - timer.period;
  if (timer.orderSeq) timer.order = timer.orderSeq.next();
}

/**
 * Native nativeLoop 0x6533c holds midas_mutex across the whole timerLoop and
 * dispatches the snapshotted connection callback while the mutex is held.
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
function dispatchDeferredRanking(c, f) {
  if (!f.deferredRankingConnect) return;
  const dispatch = f.deferredRankingConnect;
  f.deferredRankingConnect = null;
  dispatch();
}

/**
 * Clear the frame-load barrier unless the title banner is live: S07-02 keeps
 * an unconsumed nativeTitleFrameLoadOwner barrier for the next title view.
 * @param {any} c
 * @returns {void}
 */
function clearFrameLoadUnlessTitleBanner(c) {
  const title = titleBucket(c);
  const titleBannerPreserve = packIdOf(c) === 1 && screenOf(c) === 'title'
    && title?.titleMenu?.state?.view === 'title';
  if (titleBannerPreserve) return;
  callLane(c, 'clearNativeFrameLoad');
}

/**
 * timerCB 0x568c8/cc finishes BGM/effects before the completion sample in
 * MyTimer_setTimerAfterPaint 0x56780 for every owner.
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
function finishFrameTransaction(c, f) {
  const timer = f.timer;
  try {
    timer.busy = false;
    screenBucket(c).nativeFramePrepareAtStart = null;
    if (timer.epoch !== f.epoch) {
      rearmAfterShow(c, f);
    } else {
      const completed = frameClock(c);
      if (anyPatchOn(c, ['ROP1-B111', 'ROP1-B133', 'ROP1-B266'])) patchedRearm(c, f, completed);
      else nativeRearm(c, f, completed);
    }
    clearFrameLoadUnlessTitleBanner(c);
    dispatchDeferredRanking(c, f);
  } finally {
    frameDeliveryOf(c)?.finish(f.busyFrame);
  }
}

/* ------------------------------------------------------------------ *
 * Frame bodies: splash, title, terminal, quicksave, minimap, menus, room
 * ------------------------------------------------------------------ */

/**
 * @param {any} error
 * @returns {void}
 */
function logLaneError(error) {
  try {
    globalThis.console?.error?.(error);
  } catch {
    /* expected: diagnostics must never break the host */
  }
}

/**
 * @param {any} c
 * @param {any} error
 * @param {number} token
 * @returns {void}
 */
function reportLaneError(c, error, token) {
  const report = laneApi(c, 'reportError');
  if (report) {
    report(error, token);
    return;
  }
  logLaneError(error);
}

/**
 * @param {any} c
 * @returns {any}
 */
function currentFrameBgmOwner(c) {
  if (packIdOf(c) !== 1) return null;
  if (screenOf(c) === 'game' && sessionOf(c)) return { session: sessionOf(c), token: requestOf(c) };
  if (screenOf(c) === 'title') return { session: NATIVE_TITLE_FRAME_LOAD_OWNER, token: requestOf(c), title: true };
  return null;
}

/**
 * @param {any} c
 * @param {any} f
 * @param {(anchor: number, period: number) => boolean} admit
 * @returns {void}
 */
function splashFrame(c, f, admit) {
  const screen = screenBucket(c);
  const timers = timersBucket(c);
  if (!screen.splash) {
    timers.lastSplashTick = f.now;
    return;
  }
  if (!timers.lastSplashTick && (packIdOf(c) !== 1 || (!screen.splash.presented && !screen.splash.loadWhat))) {
    timers.lastSplashTick = f.now;
  }
  const due = f.timer
    ? admit(timers.lastSplashTick, SPLASH_CADENCE_MS)
    : splashTickDue(timers.lastSplashTick, f.now, SPLASH_CADENCE_MS);
  if (!due) return;
  timers.lastSplashTick = f.timer
    ? f.now : nextTickAnchor(timers.lastSplashTick, f.now, SPLASH_CADENCE_MS);
  const token = requestOf(c);
  try {
    f.paintWork = callLane(c, 'splashOwnerTick', token);
  } catch (error) {
    reportLaneError(c, error, token);
  }
}

/**
 * Approved ROP1-B118 (S23-01, round 10): the APK drops MC_netConnect's -1 in
 * _midas_funcLibConnectTimerCB and leaves _iNetConTime=-1 so page 3 waits
 * forever; the port routes that failed connect through Network_Error to retry
 * page 2. The controller is created with the same policy branch
 * (`connectClock`) in the terminal lane; this timer dispatch keeps the native
 * registration order either way.
 * @param {any} c
 * @param {number} sample
 * @returns {boolean}
 */
function dispatchRankingConnect(c, sample) {
  if (packIdOf(c) !== 1) return false;
  const overlay = terminalBucket(c).rankingOverlay;
  if (!overlay?.controller?.stepConnect) return false;
  // Approved ROP1-B118 (S23-01, round 10): the APK drops MC_netConnect's -1 in _midas_funcLibConnectTimerCB and leaves _iNetConTime=-1 so page 3 waits forever; the port routes that failed connect through Network_Error to retry page 2.
  if (!overlay.controller.stepConnect(sample)?.changed) return false;
  firePatch(c, 'ROP1-B118', 'frame-loop:ranking-connect', { sample });
  overlay.painted = false;
  overlay.mount?.refresh?.();
  chromeBucket(c).lastPanelSig = null;
  callLane(c, 'syncChrome');
  return true;
}

/**
 * timerLoop collects due timers in registration-list order and dispatches
 * them FIFO (0x6919c..0x691ec). Keep the main callback first only when its
 * registration precedes the connection registration; every main rearm
 * (MyTimer_setTimerAfterPaint) appends it at the tail.
 * @param {any} c
 * @param {number} now
 * @param {any} timer
 * @returns {boolean} true when the connection callback must wait for paint
 */
function titleRankingGate(c, now, timer) {
  const overlay = terminalBucket(c).rankingOverlay;
  if (!overlay) return false;
  const controller = overlay.controller;
  const connectDueAt = controller?.connectDueAt ?? null;
  const mainDueAt = timer?.deadline ?? null;
  const order = controller?.timerOrder ?? null;
  if (order && timer && timer.orderSeq !== order) {
    // This main reservation was registered before the connection timer (or
    // belongs to an earlier overlay): MC_knlSetTimer would have appended it
    // first, so it precedes every later connection arm.
    timer.orderSeq = order;
    timer.order = 0;
  }
  const connectDue = connectDueAt !== null && now + TIMER_LOOKAHEAD_MS > connectDueAt;
  const mainDue = timer !== null && mainDueAt !== null && now + TIMER_LOOKAHEAD_MS > mainDueAt;
  const mainOrder = timer?.order;
  const connectOrder = controller?.connectOrder ?? null;
  const deferred = connectDue && mainDue
    && (order !== null && mainOrder !== undefined && connectOrder !== null
      ? mainOrder < connectOrder
      : mainDueAt <= connectDueAt);
  if (!deferred) dispatchRankingConnect(c, now);
  return deferred;
}

/**
 * @param {any} c
 * @param {any} token
 * @param {any} bgmOwner
 * @returns {any}
 */
function titlePaintForFrame(c, token, bgmOwner) {
  const title = titleBucket(c);
  const owner = audioOwnerOf(c);
  const resumeTitleBgm = packIdOf(c) === 1 && owner
    ? owner.snapshot?.()?.nativeRenderIntent ?? null : null;
  const optionsAudioHeld = callLane(c, 'isOptionsAudioHeld') === true;
  const checkRetainedTitleBgm = packIdOf(c) === 1 && !resumeTitleBgm && !optionsAudioHeld
    && Boolean(owner?.snapshot?.()?.nativeRetainedKey);
  // Past the splash the original menu owns the frame (its own
  // backdrop + label animation); the splash keeps the title art.
  const paintTitleNow = () => {
    if (packIdOf(c) === 1 && terminalBucket(c).rankingOverlay) {
      // NetMenu_Render 0x5935c: the initial loading Render remains due until painted.
      return callLane(c, 'paintRankingOverlay', token);
    }
    if (title?.titleMenu && title.titleMenu.state.view !== 'title') {
      return callLane(c, 'paintTitleMenuOverlay', token);
    }
    return callLane(c, 'drawTitle', token);
  };
  // MenuFrame_SetElementFunc 0x51f24..0x51f30 loads clip 8 and plays it
  // synchronously inside loader4's Process (TitleFrame_KeyPressed 0x5e224
  // -> LoadFrame_setLoadWhat 0x4d548); its Render cannot precede the
  // MediaPlayer.prepare (classes.dex 0x3bc84) of that new clip.
  // S07-02: the title banner itself paints at the native cadence without
  // waiting on the handoff bgm:8 network preparation.
  const bannerPaintsWithoutWait = packIdOf(c) === 1 && title?.titleMenu?.state?.view === 'title';
  const titleLoad = bgmOwner && laneApi(c, 'awaitNativeFrameLoad') && !bannerPaintsWithoutWait
    ? callLane(c, 'awaitNativeFrameLoad', bgmOwner.session, token) : null;
  const titlePaint = titleLoad ? titleLoad.then(paintTitleNow) : paintTitleNow();
  if (!resumeTitleBgm && !checkRetainedTitleBgm) return titlePaint;
  return Promise.resolve(titlePaint).then((status) => {
    // timerCB0x568c4 flushes before CheckPlayBGM0x568c8. Null Show
    // callbacks cannot restart the released player before this boundary;
    // OptionMenu frees its clip when stopped (0x5a930 / S16-01), so an open
    // Options page never replays retained title music here.
    if (status === 'painted' && screenOf(c) === 'title' && c?.gate?.isCurrent?.(token) === true
      && !appHiddenOf(c)) {
      if (resumeTitleBgm && owner?.finishBgmRender?.(resumeTitleBgm)) {
        callLane(c, 'ensureTrack', callLane(c, 'desiredTrackKey'), token, { retry: true });
      } else if (optionsBucket(c).bgmEnabled === true
        && callLane(c, 'isOptionsAudioHeld') !== true
        && hostState(c)?.audio?.muted !== true
        && !terminalBucket(c).rankingOverlay
        && !terminalBucket(c).exitOverlay) {
        const retainedKey = owner?.snapshot?.()?.nativeRetainedKey;
        if (retainedKey) callLane(c, 'ensureTrack', retainedKey, token);
      }
    }
    return status;
  });
}

/**
 * S07-V01: release the loader4 input ownership only once the first main-menu
 * frame has been presented (or failed), mirroring the native atomic
 * LoadFrame_Process case4 + MenuFrame_Render flush.
 * @param {any} c
 * @param {any} titlePaint
 * @returns {void}
 */
function releaseTitleDismissAfterPaint(c, titlePaint) {
  if (!titlePaint || typeof titlePaint.then !== 'function') return;
  const release = /** @param {any} status @returns {void} */ (status) => {
    if (status !== 'painted' && status !== 'failed') return;
    const title = titleBucket(c);
    if (!title.pendingNativeTitleDismiss || title.pendingNativeTitleDismiss.loading !== true) return;
    if (callLane(c, 'nativeTitleDismissOwnsInput') !== true) return;
    title.pendingNativeTitleDismiss = null;
    callLane(c, 'refreshTitleMount');
    callLane(c, 'syncChrome');
  };
  titlePaint.then(release, () => release('failed'));
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
function titleFrame(c, f) {
  // The exit adapter represents HideNotify: no guest timer runs behind it.
  if (f.nativePack1 && terminalBucket(c).exitOverlay) return;
  const token = requestOf(c);
  if (f.nativePack1 && titleRankingGate(c, f.now, f.timer)) {
    f.deferredRankingConnect = () => {
      if (screenOf(c) !== 'title' || c?.gate?.isCurrent?.(token) !== true) return;
      dispatchRankingConnect(c, frameClock(c));
    };
  }
  const continueWork = /** @param {any} work @returns {void} */ (work) => { f.paintWork = work; };
  const continueAdmit = f.timer ? /** @param {any} anchor @param {any} period */ (anchor, period) => admitFrame(c, f, anchor, period) : null;
  if (callLane(c, 'processNativeTitleContinue', f.now, continueAdmit, continueWork)) return;
  const timers = timersBucket(c);
  if (!timers.lastTick) timers.lastTick = f.now;
  if (f.timer
    ? !admitFrame(c, f, timers.lastTick, f.timer.period)
    : f.now - timers.lastTick < TITLE_CADENCE_MS) return;
  // No runaway catchup: advance one phase-preserving period (native
  // MyTimer_setTimerAfterPaint 0x56778) instead of stepping repeatedly.
  timers.lastTick = f.timer ? f.now : nextTickAnchor(timers.lastTick, f.now, TITLE_CADENCE_MS);
  if (packIdOf(c) === 1) {
    // MainFrame_Process runs even if the subsequent paint is stale/failed.
    // Approved ROP1-B21 (S07-02): the APK's 1001 -> 0 wrap closes TitleFrame's >9 input gate again; the port keeps title input open once initial frames pass.
    advanceMainFrame(c, 'frame-loop:title'); // Approved ROP1-B234 (S18-V03): advance with the counter.
    // Strict-original preserves the same 1001 -> 0 counter wrap here; the
    // title controller's >9 probe owns the input reclose, so this site only
    // reports the enabled patch and never fabricates a gate change.
    if (patchOn(c, 'ROP1-B21')) firePatch(c, 'ROP1-B21', 'frame-loop:title-frame', { frame: screenBucket(c).gameFrame });
    titleBucket(c).titleMount?.refreshGate?.();
    callLane(c, 'processNativeTitleDismiss');
  }
  if (packIdOf(c) !== 1) {
    const screen = screenBucket(c);
    screen.titleFrame = screen.titleFrame + 1 >= TITLE_FRAME_COUNT ? 0 : screen.titleFrame + 1;
  }
  f.paintWork = titlePaintForFrame(c, token, f.bgmOwner);
  releaseTitleDismissAfterPaint(c, f.paintWork);
  if (f.paintWork && typeof f.paintWork.catch === 'function') {
    f.paintWork.catch(/** @param {any} error */ (error) => reportLaneError(c, error, token));
  }
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {{ creditsLoader: boolean, gameoverMenuLoader: boolean }}
 */
function terminalLoaderFlags(c, snap) {
  const session = sessionOf(c);
  const pack1 = session?.gamePack?.id === 1;
  const creditsLoader = pack1 && snap?.wait === 'loader'
    && snap.pendingLoader?.kind === 10 && snap.pendingLoader.reason === 'gameover-credits';
  const gameoverMenuLoader = pack1 && snap?.wait === 'loader'
    && snap.pendingLoader?.kind === 5
    && ((snap.pendingLoader.reason === 'gameover-menu' && snap.pendingLoader.gameOverId === 3)
      || (snap.pendingLoader.reason === 'credits-menu' && snap.pendingLoader.gameOverId === 2));
  return { creditsLoader, gameoverMenuLoader };
}

/**
 * Final GO3/credits Render only reserves loader5. Preserve that surface and
 * MainFrame until this next due Process, then paint MenuFrame once.
 * @param {any} c
 * @param {any} f
 * @param {any} liveSession
 * @returns {void}
 */
function gameoverMenuLoaderFrame(c, f, liveSession) {
  const timers = timersBucket(c);
  if (pausedOf(c) || (f.timer ? !admitFrame(c, f, timers.lastTick, f.timer.period)
    : f.now - timers.lastTick < gameTickMsOf(c))) return;
  const liveToken = requestOf(c);
  try {
    timers.lastTick = f.timer ? f.now : nextTickAnchor(timers.lastTick, f.now, gameTickMsOf(c));
    advanceMainFrame(c, 'frame-loop:gameover-menu'); // Approved ROP1-B234 (S18-V03): advance with the counter.
    liveSession.tick();
    callLane(c, 'consumeEntryEffects', liveToken);
    if (sessionOf(c) !== liveSession || c?.gate?.isCurrent?.(liveToken) !== true
      || requestOf(c) !== liveToken) return;
    callLane(c, 'backToTitle', { mainMenu: true, scheduledLoader: true });
    const titleLoad = laneApi(c, 'awaitNativeFrameLoad')
      ? callLane(c, 'awaitNativeFrameLoad', NATIVE_TITLE_FRAME_LOAD_OWNER, requestOf(c)) : null;
    const paintTitle = () => callLane(c, 'paintTitleMenuOverlay', requestOf(c));
    const painting = titleLoad ? titleLoad.then(paintTitle) : paintTitle();
    f.paintWork = Promise.resolve(painting).catch((error) => reportLaneError(c, error, requestOf(c)));
  } catch (error) {
    callLane(c, 'pauseWithBoundary', error, liveToken);
  }
}

/**
 * The final GO Render only reserves loader10. Consume it once at the next due
 * Process, then give that same frame to Credits_Render.
 * @param {any} c
 * @param {any} f
 * @param {any} liveSession
 * @returns {void}
 */
function creditsLoaderFrame(c, f, liveSession) {
  const timers = timersBucket(c);
  if (f.timer ? !admitFrame(c, f, timers.lastTick, f.timer.period)
    : f.now - timers.lastTick < gameTickMsOf(c)) return;
  const liveToken = requestOf(c);
  try {
    liveSession.tick();
    callLane(c, 'consumeEntryEffects', liveToken);
  } catch (error) {
    callLane(c, 'pauseWithBoundary', error, liveToken);
    return;
  }
  if (sessionOf(c) !== liveSession || c?.gate?.isCurrent?.(liveToken) !== true) return;
}

/**
 * @param {any} c
 * @param {any} token
 * @returns {boolean}
 */
function paintBegin(c, token) {
  const owner = paintOwnerOf(c);
  if (!owner || typeof owner.begin !== 'function') return true;
  return Boolean(owner.begin(token));
}

/**
 * @param {any} c
 * @param {any} token
 * @returns {void}
 */
function paintFinish(c, token) {
  const owner = paintOwnerOf(c);
  try {
    owner?.finish?.(token);
  } catch {
    /* expected: a detached paint owner may reject a release */
  }
}

/**
 * @param {any} c
 * @param {any} f
 * @param {any} owner
 * @param {boolean} gameover
 * @returns {void}
 */
function paintTerminalOwner(c, f, owner, gameover) {
  const paint = (deferred = false) => {
    const liveSession = sessionOf(c);
    const ownerRef = gameover ? terminalBucket(c).terminalGo : terminalBucket(c).terminalCredits;
    if (!owner?.ready
      || (deferred && (ownerRef !== owner || liveSession !== owner.sessionRef
        || c?.gate?.isCurrent?.(requestOf(c)) !== true))
      || !paintBegin(c, requestOf(c))) return 'stale';
    try {
      if (gameover) callLane(c, 'stepGameOverOwner', f.now, Boolean(f.timer));
      else callLane(c, 'stepCreditsOwner', f.now, Boolean(f.timer));
    } finally {
      paintFinish(c, requestOf(c));
    }
    try {
      if (gameover) callLane(c, 'drainGameOverCompletion');
      else callLane(c, 'drainCreditsCompletion');
    } catch {
      /* expected: completion drain is best-effort */
    }
    if (c?.gate?.isCurrent?.(requestOf(c)) === true) callLane(c, 'syncChrome');
    return 'painted';
  };
  if (owner && !owner.ready) {
    if (f.nativePack1) f.paintWork = owner.preflight.then(/** @param {any} status */ (status) => (status === 'ready' ? paint(true) : status));
    else void owner.preflight;
    if (c?.gate?.isCurrent?.(requestOf(c)) === true) {
      callLane(c, 'syncChrome');
      if (INSPECT) callLane(c, 'buildInspector');
    }
    return;
  }
  if (owner?.ready) paint();
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {boolean} true when this frame belongs to a terminal owner
 */
function terminalFrame(c, f) {
  const session = sessionOf(c);
  const snap = sessionBucket(c).lastSnap;
  if (!snap || haltOf(c) || !session) return false;
  const flags = terminalLoaderFlags(c, snap);
  const waiting = snap.wait === 'gameover' || snap.wait === 'credits'
    || flags.creditsLoader || flags.gameoverMenuLoader;
  if (!waiting) return false;
  const timers = timersBucket(c);
  // GO0/1/3 do not call native PlaytimePause/Start: retain the inherited
  // clock through their animations. GO2/credits keep their paused policy.
  if (!f.nativePack1) timers.lastPlaytimeTick = f.now;
  timers.lastMenuTick = f.now;
  if (paintBusy(c)) return true;
  if (flags.gameoverMenuLoader) {
    gameoverMenuLoaderFrame(c, f, session);
    return true;
  }
  if (flags.creditsLoader) {
    creditsLoaderFrame(c, f, session);
  }
  if (f.timer && !f.started && !admitFrame(c, f, timers.lastTick, f.timer.period)) return true;
  timers.lastTick = f.now; // other packs' terminals retain their private cadence
  if (snap.wait === 'gameover') paintTerminalOwner(c, f, callLane(c, 'ensureGameOverOwner', { loaderProcess: true }), true);
  else paintTerminalOwner(c, f, callLane(c, 'ensureCreditsOwner'), false);
  return true;
}

/**
 * MainFrame_Process still advances with QuikSave as its render owner. Its
 * GameFrame_Render animates the room, but never runs the room VM.
 * @param {any} c
 * @param {any} f
 * @returns {boolean}
 */
function quicksaveFrame(c, f) {
  const quicksave = hostState(c)?.quicksave ?? {};
  const timers = timersBucket(c);
  if (!quicksave.quickSaveState?.nativePack1 || pausedOf(c) || haltOf(c) || !sessionOf(c)
    || nativeMenuIsOpen(c) || minimapIsOpen(c)) return false;
  if (!f.nativePack1) timers.lastPlaytimeTick = f.now;
  timers.lastMenuTick = f.now;
  if (!timers.lastTick) timers.lastTick = f.now;
  if (paintBusy(c) || (f.timer ? !admitFrame(c, f, timers.lastTick, f.timer.period)
    : f.now - timers.lastTick < gameTickMsOf(c))) return true;
  timers.lastTick = f.timer ? f.now : nextTickAnchor(timers.lastTick, f.now, gameTickMsOf(c));
  advanceMainFrame(c, 'frame-loop:quicksave'); // Approved ROP1-B234 (S18-V03): advance with the counter.
  f.paintWork = Promise.resolve(callLane(c, 'renderGame', requestOf(c), null, true))
    .catch((error) => reportLaneError(c, error, requestOf(c)));
  return true;
}

/**
 * MiniMap retains the default game cadence. MainFrame_Null freezes gameplay,
 * but MainFrame_Process and drawMap still animate each frame. The '*'
 * KeyProcess branch pauses gas only; PlaytimePause is not called.
 * @param {any} c
 * @param {any} f
 * @returns {boolean}
 */
function minimapFrame(c, f) {
  const timers = timersBucket(c);
  if (sessionOf(c)?.gamePack?.id !== 1 || !minimapIsOpen(c) || pausedOf(c) || haltOf(c)) return false;
  if (!f.nativePack1) timers.lastPlaytimeTick = f.now;
  timers.lastMenuTick = f.now;
  if (!timers.lastTick) timers.lastTick = f.now;
  const controller = minimapOf(c);
  if (paintBusy(c) || controller?.isPainting?.() === true
    || (f.timer ? !admitFrame(c, f, timers.lastTick, f.timer.period)
      : f.now - timers.lastTick < gameTickMsOf(c))) return true;
  timers.lastTick = f.timer ? f.now : nextTickAnchor(timers.lastTick, f.now, gameTickMsOf(c));
  advanceMainFrame(c, 'frame-loop:minimap'); // Approved ROP1-B234 (S18-V03): advance with the counter.
  f.paintWork = Promise.resolve(controller?.repaint?.());
  return true;
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
function menuCadenceTick(c, f) {
  const timers = timersBucket(c);
  const session = sessionOf(c);
  const due = f.timer ? (!paintBusy(c) && admitFrame(c, f, timers.lastMenuTick, f.timer.period))
    : f.now - timers.lastMenuTick >= MENU_CADENCE_MS;
  if (!due) return;
  timers.lastMenuTick = f.timer ? f.now : nextTickAnchor(timers.lastMenuTick, f.now, MENU_CADENCE_MS);
  if (session?.gamePack?.id === 1) {
    advanceMainFrame(c, 'frame-loop:menu'); // Approved ROP1-B234 (S18-V03): advance with the counter.
  } else {
    screenBucket(c).gameFrame += 1;
  }
  timers.menuTickCount += 1;
  if (!paintBusy(c)) {
    f.paintWork = Promise.resolve(callLane(c, 'renderGame', requestOf(c), null, true))
      .catch((error) => reportLaneError(c, error, requestOf(c)));
  }
  // Revalidate keyboard/old-control ownership while real menu frames run.
  if (timers.menuTickCount % 4 === 0) callLane(c, 'revalidateMenuOwnership');
}

/**
 * Pack-1 pause freezes the clock at the toggle, so this tick is a no-op
 * there; other packs keep counting through the host pause.
 * @param {any} c
 * @param {any} f
 * @returns {boolean} true when a modal/error owner consumed the frame
 */
function modalFrame(c, f) {
  const timers = timersBucket(c);
  const quickSaveOwns = callLane(c, 'quickSaveOwnsInput') === true;
  const frameErrorOwns = callLane(c, 'frameErrorOwnsGameplay') === true;
  if (!pausedOf(c) && !minimapIsOpen(c) && !nativeMenuIsOpen(c) && !quickSaveOwns && !frameErrorOwns) {
    timers.lastMenuTick = 0;
    timers.lastQuickRetry = 0;
    return false;
  }
  if (pausedOf(c)) callLane(c, 'tickTimer', requestOf(c));
  // EventMgr's choice notebook inherits its running playtime segment
  // (0x37a2c -> 0x3b2b8); ordinary GameFrame entry paused it at 0x3d900.
  // Modal owners freeze gas and session progress. Close restores.
  timers.lastTick = f.now; // re-anchor so resume never bursts catchup ticks
  if (!f.nativePack1) timers.lastPlaytimeTick = f.now;
  if (nativeMenuIsOpen(c) && !pausedOf(c) && !minimapIsOpen(c) && !haltOf(c) && sessionOf(c)) {
    if (!timers.lastMenuTick) timers.lastMenuTick = f.now;
    menuCadenceTick(c, f);
  } else {
    timers.lastMenuTick = f.now;
  }
  // Genuine same-plan quicksave retry: while the CURRENT quicksave owner
  // holds input (including post-write DONE with a late paint fault and no
  // receipt yet), schedule the same plan's render on a bounded cadence.
  if (quickSaveOwns && !nativeMenuIsOpen(c) && !pausedOf(c) && !haltOf(c) && sessionOf(c)) {
    if (!timers.lastQuickRetry) timers.lastQuickRetry = f.now;
    const due = laneApi(c, 'quickSaveRetryDue')
      ? callLane(c, 'quickSaveRetryDue', f.now, timers.lastQuickRetry)
      : f.now - timers.lastQuickRetry >= 120;
    if (due) {
      timers.lastQuickRetry = f.now;
      if (!paintBusy(c)) {
        Promise.resolve(callLane(c, 'renderGame', requestOf(c)))
          .catch((error) => reportLaneError(c, error, requestOf(c)));
      }
    }
  } else if (!quickSaveOwns) {
    timers.lastQuickRetry = 0;
  }
  return true;
}

/**
 * @param {any} c
 * @param {any} f
 * @param {any} session
 * @param {boolean} terminalWait
 * @returns {void}
 */
function accrueRoomPlaytime(c, f, session, terminalWait) {
  const timers = timersBucket(c);
  const saveReturn = timers.pendingRoomTimerResume;
  if (saveReturn?.playtime === true && saveReturn.session === session
    && saveReturn.request === requestOf(c) && saveReturn.timer === timers.timerRun
    && !f.nativePack1) timers.lastPlaytimeTick = f.now;
  const checkpointResume = timers.pendingCheckpointPlaytimeResume;
  if (checkpointResume) {
    const current = checkpointResume.session === session && checkpointResume.request === requestOf(c)
      && c?.gate?.isCurrent?.(requestOf(c)) === true && session?.gamePack?.id === 1;
    if (!current) timers.pendingCheckpointPlaytimeResume = null;
    /* GameFrame Process owns the resume. */
  }
  if (f.nativePack1) return;
  if (!timers.lastPlaytimeTick) timers.lastPlaytimeTick = f.now;
  if (session && !haltOf(c) && !terminalWait) timers.playtimeMs += Math.max(0, f.now - timers.lastPlaytimeTick);
  timers.lastPlaytimeTick = f.now;
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
function roomMiniFrame(c, f) {
  const timers = timersBucket(c);
  // Minigame owns this frame (controller clock/paint/input): the room
  // stays frozen; only playtime and the room-expiry conversion run here.
  callLane(c, 'checkMiniRoomExpiry');
  const loop = frameLoopOf(c);
  if (f.timer && loop && loop.miniFrame && admitFrame(c, f, timers.lastTick, f.timer.period)) {
    const callback = loop.miniFrame;
    loop.miniFrame = null;
    callback(f.now);
  }
  timers.lastTick = f.now;
}

/**
 * @param {any} c
 * @param {any} f
 * @param {any} session
 * @returns {void}
 */
function roomTick(c, f, session) {
  const timers = timersBucket(c);
  const freshTitleLoader = packIdOf(c) === 1 && session?.pendingLoader?.kind === 6
    && session.pendingLoader.reason === 'new-game';
  if (!timers.lastTick && !freshTitleLoader) timers.lastTick = f.now;
  const pendingPeriod = freshTitleLoader ? MENU_CADENCE_MS : gameTickMsOf(c);
  if (f.timer
    ? (paintBusy(c) || haltOf(c) || !session || !admitFrame(c, f, timers.lastTick, f.timer.period))
    : f.now - timers.lastTick < pendingPeriod) return;
  // [audit-J2] tick-dropped-while-paint-in-flight: never advance lastTick if
  // paint is in flight or engine halted; otherwise the tick is lost without stepping.
  if (paintBusy(c) || haltOf(c) || !session) return;
  // LoadFrame_Finalize 0x4d694 changes the rate inside this callback.
  if (f.timer || freshTitleLoader) timers.lastTick = f.now;
  else timers.lastTick = nextTickAnchor(timers.lastTick, f.now, gameTickMsOf(c));
  callLane(c, 'tickTimer', requestOf(c));
  if (haltOf(c) || paintBusy(c)) return;
  f.paintWork = gameStepFor(c, requestOf(c));
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
function roomFrame(c, f) {
  const session = sessionOf(c);
  const snap = session?.snapshot?.();
  const terminalWait = snap && (snap.wait === 'gameover' || snap.wait === 'credits');
  accrueRoomPlaytime(c, f, session, terminalWait);
  if (hostState(c)?.minigame?.mg) {
    roomMiniFrame(c, f);
    return;
  }
  roomTick(c, f, session);
}

/* ------------------------------------------------------------------ *
 * Paint settlement and frame entry
 * ------------------------------------------------------------------ */

/**
 * @param {any} c
 * @param {any} resumeBgm
 * @returns {boolean}
 */
function creditsReceiptCurrent(c, resumeBgm) {
  const receipts = terminalBucket(c).lastTerminalReceipts;
  const last = typeof receipts !== 'undefined' && Array.isArray(receipts) && receipts.length > 0
    ? receipts[receipts.length - 1]
    : null;
  return Boolean((sessionOf(c)?.gamePack?.id === 1)
    && last && last.family === 'credits'
    && last.request === requestOf(c)
    && (!resumeBgm?.owner || (last.sessionToken === resumeBgm.owner.sessionToken
      && last.occurrence === resumeBgm.owner.occurrenceBound))
    && resumeBgm && last.paintSerial > resumeBgm.paintSeq
    && resumeBgm.key);
}

/**
 * timerCB 0x568c8 checks BGM after Process/Render for every owner.
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
function serviceTailMapBgm(c, f) {
  if (!f.bgmOwner || sessionOf(c) !== f.bgmOwner.session || screenOf(c) !== 'game') return;
  if (!laneApi(c, 'serviceNativeMapBgm') || callLane(c, 'isOptionsAudioHeld') === true) return;
  if (appHiddenOf(c)) return;
  callLane(c, 'serviceNativeMapBgm', f.bgmOwner.token);
}

/**
 * Null notebook/credits ShowNotify only resumes a retained clip.
 * @param {any} c
 * @returns {void}
 */
function resumeTailBgm(c) {
  const loop = frameLoopOf(c);
  const resumeBgm = typeof loop === 'function' ? loop.nativeBgmResume : null;
  if (!resumeBgm || screenOf(c) !== 'game' || appHiddenOf(c)
    || resumeBgm.session !== sessionOf(c) || resumeBgm.request !== requestOf(c)
    || c?.gate?.isCurrent?.(requestOf(c)) !== true) return;
  const credits = terminalBucket(c).terminalCredits;
  const creditsCurrent = resumeBgm.wait === 'credits'
    ? ((credits && (!resumeBgm.owner || credits === resumeBgm.owner)
        && credits.sessionRef === sessionOf(c) && credits.paintSerial > resumeBgm.paintSeq)
      || creditsReceiptCurrent(c, resumeBgm))
    : resumeBgm.wait !== 'loader'
      && (menuBucket(c).menuPaintIdentity?.seq ?? 0) > resumeBgm.paintSeq;
  if (!creditsCurrent) return;
  if (typeof loop === 'function') loop.nativeBgmResume = null;
  const owner = audioOwnerOf(c);
  if (owner?.finishBgmRender?.(resumeBgm.intent)) {
    callLane(c, 'ensureTrack', resumeBgm.key, requestOf(c), { retry: true });
  }
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {any}
 */
function tailLoadOwner(c, f) {
  // S07-02: the title banner paints at the native cadence without waiting
  // on the handoff bgm:8 preparation, so banner frames skip the tail
  // barrier too and keep it for the next main/later title view.
  const title = titleBucket(c);
  const bannerTailSkip = f.nativePack1 && screenOf(c) === 'title' && title?.titleMenu?.state?.view === 'title';
  return bannerTailSkip ? null : currentFrameBgmOwner(c);
}

/**
 * timerCB 0x568c4 flushes, then 0x568c8 CheckPlayBGM restarts its retained
 * clip; the timer tail's own clip start prepares before the re-arm.
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
function settleFrameTail(c, f) {
  let tailLoad = null;
  try {
    serviceTailMapBgm(c, f);
    resumeTailBgm(c);
    const owner = tailLoadOwner(c, f);
    tailLoad = owner && laneApi(c, 'awaitNativeFrameLoad')
      ? callLane(c, 'awaitNativeFrameLoad', owner.session, owner.token) : null;
  } finally {
    const finish = () => finishFrameTransaction(c, f);
    if (tailLoad && typeof tailLoad.then === 'function') tailLoad.then(finish, finish);
    else finish();
  }
}

/**
 * @param {any} c
 * @param {any} f
 * @param {any} status
 * @returns {void}
 */
function completeAfterPaint(c, f, status) {
  if (f.timer.epoch !== f.epoch) {
    finishFrameTransaction(c, f);
    return;
  }
  if (status === 'stale') {
    try {
      f.timer.busy = false;
      screenBucket(c).nativeFramePrepareAtStart = null;
      clearFrameLoadUnlessTitleBanner(c);
      dispatchDeferredRanking(c, f);
    } finally {
      frameDeliveryOf(c)?.finish(f.busyFrame);
    }
    return;
  }
  settleFrameTail(c, f);
}

/**
 * S07-02: the title banner (view 'title') paints at the native cadence
 * without waiting on the handoff bgm:8 preparation; banner frames settle
 * immediately and leave the unconsumed barrier in place for the next view.
 * @param {any} c
 * @param {any} f
 * @param {any} status
 * @returns {void}
 */
function afterPaint(c, f, status) {
  const title = titleBucket(c);
  const bannerPaintsWithoutWait = f.nativePack1 && screenOf(c) === 'title'
    && title?.titleMenu?.state?.view === 'title';
  if (bannerPaintsWithoutWait) {
    const preserved = currentFrameBgmOwner(c);
    const preservedLoad = preserved && laneApi(c, 'nativeFrameLoadBarrier')
      ? callLane(c, 'nativeFrameLoadBarrier', preserved.session, preserved.token) : null;
    if (preservedLoad) {
      const keepSettled = () => {
        const current = laneApi(c, 'nativeFrameLoadBarrier')
          ? callLane(c, 'nativeFrameLoadBarrier', preserved.session, preserved.token) : null;
        if (current === preservedLoad) callLane(c, 'clearNativeFrameLoad', preserved.session, preserved.token);
      };
      preservedLoad.then(keepSettled, keepSettled);
    }
    completeAfterPaint(c, f, status);
    return;
  }
  const owner = currentFrameBgmOwner(c);
  const nativeLoad = owner && laneApi(c, 'nativeFrameLoadBarrier')
    ? callLane(c, 'nativeFrameLoadBarrier', owner.session, owner.token) : null;
  if (!nativeLoad) {
    completeAfterPaint(c, f, status);
    return;
  }
  const finish = () => {
    callLane(c, 'clearNativeFrameLoad', owner.session, owner.token);
    completeAfterPaint(c, f, status);
  };
  nativeLoad.then(finish, finish);
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
function settlePaint(c, f) {
  if (f.paintWork && typeof f.paintWork.then === 'function') {
    f.paintWork.then(
      /** @param {any} status */ (status) => afterPaint(c, f, status),
      /** @param {any} status */ (status) => afterPaint(c, f, status),
    );
    return;
  }
  afterPaint(c, f, f.paintWork);
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
function runFrameBody(c, f) {
  const timers = timersBucket(c);
  // [audit-J2] blur-pauses-clocks-but-not-the-frame-loop: native MainFrame_HideNotify
  // 0x4e294 unsets timer; ticks freeze while hidden/blurred.
  if (appHiddenOf(c)) {
    timers.lastTick = f.now;
    if (!f.nativePack1) timers.lastPlaytimeTick = f.now;
    return;
  }
  // rAF polls the guest timer once. A late poll admits at most one frame;
  // its actual start and completed work determine the next reservation.
  const admit = /** @param {any} anchor @param {any} period @returns {boolean} */ (anchor, period) => admitFrame(c, f, anchor, period);
  if (screenOf(c) === 'splash') {
    splashFrame(c, f, admit);
    return;
  }
  if (screenOf(c) === 'title') {
    titleFrame(c, f);
    return;
  }
  if (screenOf(c) !== 'game') return;
  const returnAdmit = f.timer ? admit : null;
  const returnWork = /** @param {any} work @returns {void} */ (work) => { f.paintWork = work; };
  if (callLane(c, 'processNativeTitleReturn', f.now, returnAdmit, returnWork)) return;
  if (terminalFrame(c, f)) return;
  if (quicksaveFrame(c, f)) return;
  if (minimapFrame(c, f)) return;
  if (modalFrame(c, f)) return;
  roomFrame(c, f);
}

/**
 * @param {any} c
 * @param {any} loop
 * @param {number} [now]
 * @returns {void}
 */
function frameLoopBody(c, loop, now) {
  rop1RequestFrame(c, loop);
  // timerCB0x56874 owns one Process/Render/flush/audio transaction. The
  // deadline belongs to that transaction, even when Render changes owners.
  const nativePack1 = packIdOf(c) === 1;
  // GameSurface.onDrawFrame (DEX 0x3cfac..0x3cfb2) retries pending resume
  // before the guest frame, including after loading or halt rejects Show.
  if (nativePack1) frameDeliveryOf(c)?.retry();
  let frameNowValue = typeof now === 'number' ? now : monotonicNow(c);
  // Approved ROP1-B66 (S18-02): APK ftime deadlines stall after clock corrections; use one monotonic clock for every frame reservation.
  if (nativePack1) frameNowValue = frameEntryClock(c);
  const timer = nativePack1 ? ensureNativeTimer(c) : null;
  if (nativePack1 && screenOf(c) === 'game' && sessionOf(c)) samplePlaytime(c);
  const f = createFrameContext(timer, frameNowValue);
  f.nativePack1 = nativePack1;
  f.bgmOwner = currentFrameBgmOwner(c);
  if (timer) pollTimerLattice(c, timer, frameNowValue, f.epoch);
  if (timer?.busy) return;
  // S16-V01: an input/resource callback that started a new clip holds the
  // guest frame while PlayBgmSound 0x5c6c4 prepares it. Native input holds
  // midas_mutex (nativeKeyHandleEvent 0x653f8), so this polling frame waits.
  if (nativePack1 && frameDeliveryOf(c)?.busy) return;
  try {
    runFrameBody(c, f);
  } finally {
    if (f.started) settlePaint(c, f);
  }
}

/**
 * Module-level frame pump (the former app.js singleton). Standalone tests may
 * set `frameLoop.nativeTimer` / `.miniFrame` directly; an installed lane uses
 * `c.api.frameLoop` with the same property contract.
 * @param {number} [now]
 * @returns {void}
 */
export function frameLoop(now) {
  const c = FRAME_LANES.current()?.c ?? null;
  const loop = FRAME_LANES.current()?.loop ?? frameLoop;
  frameLoopBody(c, loop, now);
}

/**
 * Module-level game tick (the former app.js singleton) for standalone
 * harnesses; installed hosts use `c.api.gameStep`.
 * @param {number} token
 * @returns {any}
 */
export function gameStep(token) {
  return gameStepFor(FRAME_LANES.current()?.c ?? null, token);
}

/**
 * Build the per-host frame pump. Every host owns its own function object so
 * sibling lanes' `.nativeTimer`/`.miniFrame` writes never cross hosts.
 * @param {any} c
 * @returns {(now?: number) => void}
 */
function createFrameLoopFor(c) {
  const loop = /** @param {number} [now] @returns {void} */ (now) => frameLoopBody(c, loop, now);
  return loop;
}

/* ------------------------------------------------------------------ *
 * Lane installer
 * ------------------------------------------------------------------ */

/**
 * Install the Pack-1 frame-loop lane on the shared host context. Idempotent:
 * a second install reuses the same callable (and its live properties).
 * @param {any} c
 * @returns {any}
 */
export function installRop1FrameLoopLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) c.state = createRop1HostState({ dom: c.dom, patchPolicy: c.patchPolicy });
  if (!c.dom) c.dom = c.state.dom;
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  if (!c.ports || typeof c.ports !== 'object') c.ports = {};
  if (!c.runtime || typeof c.runtime !== 'object') c.runtime = {};
  ensurePack1Gates(c);
  const loop = c.runtime.frameLoop && typeof c.runtime.frameLoop === 'function'
    ? c.runtime.frameLoop : createFrameLoopFor(c);
  c.runtime.frameLoop = loop;
  c.ports.frameLoop = loop;
  c.ports.gameStep = /** @param {any} token */ (token) => gameStepFor(c, token);
  FRAME_LANES.set(c, { c, loop });
  registerRop1LaneApi(c, {
    nextTickAnchor,
    shouldSkipVisibleBlurForFocusLoss: () => shouldSkipVisibleBlurForFocusLoss(c),
    shouldSkipKeyReleaseOnBlur: () => shouldSkipKeyReleaseOnBlur(c),
    hostKeyDeliveryAllowed,
    pack1InputLive: () => pack1InputLive(c),
    bindPackHostInput: /** @param {any} gesture @param {any} isLive @param {any} point @param {any} release */ (gesture, isLive, point, release) => bindPackHostInput(gesture, isLive, point, release, c),
    releasePack1KeysOnVisibleBlur: /** @param {any} event */ (event) => releasePack1KeysOnVisibleBlur(event, c),
    onAppHidden: /** @param {any} onHideDelivered */ (onHideDelivered) => onAppHidden(onHideDelivered, c),
    onAppVisible: /** @param {any} onShowDelivered */ (onShowDelivered) => onAppVisible(onShowDelivered, c),
    isAppHidden: () => isAppHidden(c),
    frameLoop: loop,
    gameStep: /** @param {any} token */ (token) => gameStepFor(c, token),
    nativeTitleFrameLoadOwner: () => NATIVE_TITLE_FRAME_LOAD_OWNER,
    installBusyFrameInput: () => installPack1FrameInput(c),
  });
  // Object handles are not functions, so bind them explicitly for the
  // sibling lanes that read `c.api.pack1Gesture` / `c.api.pack1FrameDelivery`.
  c.api.pack1Gesture = gestureOf(c);
  c.api.pack1FrameDelivery = frameDeliveryOf(c);
  return c;
}

/* ------------------------------------------------------------------ *
 * GameStep: one Process + composed Render
 * ------------------------------------------------------------------ */

/**
 * Reset the shared portrait tracker (created by the dialogue lane).
 * @param {any} c
 * @returns {void}
 */
function resetPortraits(c) {
  const portraits = c?.runtime?.portraits ?? c?.ports?.portraits ?? null;
  if (portraits && typeof portraits.reset === 'function') {
    try {
      portraits.reset();
    } catch {
      /* expected: a detached portrait tracker may reject a reset */
    }
  }
}

/**
 * @param {any} errorDetail
 * @returns {any}
 */
function wrapHaltError(errorDetail) {
  return new GameHaltError({ ...(errorDetail ?? {}), message: errorDetail?.message });
}

/**
 * @param {any} c
 * @param {any} error
 * @param {number} token
 * @returns {void}
 */
function pauseGameStep(c, error, token) {
  callLane(c, 'pauseWithBoundary', error, token);
}

/**
 * @param {any} c
 * @param {any} token
 * @returns {any}
 */
function createStepState(c, token) {
  return {
    c,
    token,
    session: sessionOf(c),
    tickSession: sessionOf(c),
    snap: null,
    miniLoaderAtTickStart: null,
    effects: [],
    loaderBoundary: null,
    loaderRetired: false,
    nativeDialogueServiced: false,
    dialogueAtTickStart: null,
    eventAtTickStart: null,
    dialogueServiceAtTickStart: 0,
    choiceResume: null,
    replacedEvent: false,
    choiceOwner: hostState(c)?.choice?.choiceOwner ?? null,
    choiceMenuOpen: null,
  };
}

/**
 * @param {any} c
 * @param {any} token
 * @param {any} snap
 * @returns {boolean}
 */
function ensureMiniLoaderOwns(c, token, snap) {
  const session = sessionOf(c);
  const mini = hostState(c)?.minigame;
  // snapshot() clones pendingLoader, so identity checks must use the live session.
  const miniLoader = session?.gamePack?.id === 1 && session.pendingLoader?.kind === 8
    ? session.pendingLoader : null;
  if (!miniLoader) return true;
  const owner = mini?.miniLoaderOwner;
  if (owner?.session === session && owner.request === token && owner.mapId === snap.mapId
    && owner.mapId === miniLoader.originMapId && owner.miniId === miniLoader.miniId
    && owner.loader === miniLoader) return true;
  pauseGameStep(c, new GameHaltError({ message: '미니게임 로더의 세션/요청 소유권이 만료되었습니다.' }), token);
  return false;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function roomControlIdle(c) {
  return !pausedOf(c) && !haltOf(c) && !hostState(c)?.minigame?.mg
    && hostState(c)?.secondary?.secondary === null
    && !nativeMenuIsOpen(c) && !minimapIsOpen(c)
    && callLane(c, 'quickSaveOwnsInput') !== true
    && callLane(c, 'frameErrorOwnsGameplay') !== true;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {number} token
 * @param {any} snap
 * @returns {boolean}
 */
function menuOpenOwnerCurrent(c, owner, token, snap) {
  const session = sessionOf(c);
  return owner?.session === session && owner.request === token
    && owner.timer === timersBucket(c).timerRun && owner.mapId === snap.mapId
    && session?.gamePack?.id === 1 && screenOf(c) === 'game' && isRoomIdle(snap)
    && snap.cursorCameraTarget == null && roomControlIdle(c);
}

/**
 * GameFrame_Process resumes before key/player/event processing
 * (0x3dde4..0x3dde8 -> 0x3dd74). An edge input can already have reserved a
 * loader before this tick; its same-owner receipt survives.
 * @param {any} c
 * @param {any} token
 * @param {any} snap
 * @returns {{ quickOpenOwner: any, quickOpenPending: boolean, menuOpenOwner: any, menuOpenPending: boolean }}
 */
function validatePendingOwners(c, token, snap) {
  const quickOpenOwner = hostState(c)?.quicksave?.pendingNativeQuickSave ?? null;
  const quickCurrent = laneApi(c, 'pendingQuickSaveIsCurrent')
    ? callLane(c, 'pendingQuickSaveIsCurrent', quickOpenOwner, token) === true
    : false;
  const quickCameraMotion = laneApi(c, 'pendingQuickSaveIsCurrent')
    && callLane(c, 'pendingQuickSaveIsCurrent', quickOpenOwner, token, true) === true;
  quicksaveBucket(c).pendingNativeQuickSave = quickOpenOwner != null && !quickCurrent
    && snap.cursorCameraTarget != null && quickCameraMotion ? quickOpenOwner : null;
  const menu = hostState(c)?.menu ?? {};
  const menuOpenOwner = menu.pendingNativeMenuOpen ?? null;
  const menuOpenPending = menuOpenOwnerCurrent(c, menuOpenOwner, token, snap);
  menu.pendingNativeMenuOpen = menuOpenOwner != null && !menuOpenPending
    && menuOpenOwner.session === sessionOf(c) && menuOpenOwner.request === token
    && menuOpenOwner.timer === timersBucket(c).timerRun && menuOpenOwner.mapId === snap.mapId
    && isRoomIdle(snap) && snap.cursorCameraTarget != null ? menuOpenOwner : null;
  return { quickOpenOwner, quickOpenPending: quickCurrent, menuOpenOwner, menuOpenPending };
}

/**
 * Only GameFrame_Process0x3dde4 resumes gas. EventMgr_OnMsgEvent0x37810
 * installs Null Process; its Render ticks must retain a hotspot's pause.
 * @param {any} c
 * @param {any} snap
 * @param {any} pending
 * @returns {void}
 */
function resumeRoomGasTimer(c, snap, pending) {
  const session = sessionOf(c);
  const timers = timersBucket(c);
  const idleRoom = session?.gamePack?.id === 1 && isRoomIdle(snap) && !timers.timerRun.running
    && (timers.timerRun.remainingMs > 0 || timers.timerRun.minutes > 0)
    && !pausedOf(c) && !hostState(c)?.minigame?.mg && !nativeMenuIsOpen(c)
    && callLane(c, 'quickSaveOwnsInput') !== true
    && callLane(c, 'frameErrorOwnsGameplay') !== true
    && snap.wait !== 'loader' && snap.pendingMapId == null;
  if (!idleRoom) return;
  callLane(c, 'resumeTimer');
  if (menuBucket(c).pendingNativeMenuOpen === pending.menuOpenOwner && pending.menuOpenOwner != null) {
    menuBucket(c).pendingNativeMenuOpen = { ...pending.menuOpenOwner, timer: timers.timerRun };
  }
  if (quicksaveBucket(c).pendingNativeQuickSave === pending.quickOpenOwner && pending.quickOpenOwner != null) {
    quicksaveBucket(c).pendingNativeQuickSave = { ...pending.quickOpenOwner, timer: timers.timerRun };
  }
  if (timers.timerRun.running) timers.pendingRoomTimerResume = null;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {{ pending: boolean, playtime: boolean }} menuResume
 * @returns {void}
 */
function resumeRoomPlaytime(c, snap, menuResume) {
  const session = sessionOf(c);
  const timers = timersBucket(c);
  const pack1 = session?.gamePack?.id === 1;
  if (menuResume.playtime && roomControlIdle(c)) {
    // Native GameFrame_Process 0x3ddd8 resumes playtime with ONE
    // MC_knlCurrentTime sample via PlaytimePause(0) at 0x3d708.
    if (!(pack1 && timers.retainedNativePlaytimePaused)) {
      timers.lastPlaytimeTick = pack1 ? Math.trunc(monotonicNow(c)) : rop1WallNow(c);
    }
    timers.pendingRoomTimerResume = null;
  }
  if (!pack1 || (!isRoomIdle(snap) && !menuResume.pending) || !roomControlIdle(c)) return;
  if (timers.retainedNativePlaytimePaused) {
    timers.retainedNativePlaytimeAnchor = Math.trunc(monotonicNow(c));
    timers.lastPlaytimeTick = timers.retainedNativePlaytimeAnchor;
  }
  timers.retainedNativePlaytimePaused = false;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} snap
 * @returns {void}
 */
function resumeCheckpointPlaytime(c, token, snap) {
  const timers = timersBucket(c);
  const checkpointResume = timers.pendingCheckpointPlaytimeResume;
  if (checkpointResume?.session !== sessionOf(c) || checkpointResume.request !== token) return;
  if (sessionOf(c)?.gamePack?.id !== 1 || !isRoomIdle(snap) || !roomControlIdle(c)) return;
  // GameFrame_Process @0x3dd78..0x3dddc resumes on the NEXT Process
  // after C0's retiring Render, charging none of the paused interval.
  timers.lastPlaytimeTick = Math.trunc(monotonicNow(c));
  timers.pendingCheckpointPlaytimeResume = null;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} snap
 * @param {any} pending
 * @returns {void}
 */
function resumeGameClocks(c, token, snap, pending) {
  const timers = timersBucket(c);
  const resumeOwner = timers.pendingRoomTimerResume;
  const menuReturnPending = resumeOwner?.session === sessionOf(c) && resumeOwner.request === token
    && resumeOwner.timer === timers.timerRun;
  if (resumeOwner && !menuReturnPending) timers.pendingRoomTimerResume = null;
  resumeRoomGasTimer(c, snap, pending);
  resumeRoomPlaytime(c, snap, {
    pending: menuReturnPending,
    playtime: menuReturnPending && resumeOwner.playtime === true,
  });
  resumeCheckpointPlaytime(c, token, snap);
}

/**
 * Approved ROP1-B132 (S18-01, round 14): the APK omitted
 * GameFrame_PlaytimePause on '*'; the port pauses playtime while the minimap
 * is open so minimap dwell is excluded. Strict-original keeps playtime
 * running through minimap dwell.
 * @param {any} c
 * @param {boolean} opened
 * @returns {void}
 */
function noteMinimapPlaytimeOpen(c, opened) {
  if (!opened || sessionOf(c)?.gamePack?.id !== 1) return;
  // Approved ROP1-B132 (S18-01, round 14): the APK omitted GameFrame_PlaytimePause on '*'; the port pauses playtime while the minimap is open so minimap dwell is excluded.
  if (!patchOn(c, 'ROP1-B132')) return;
  const timers = timersBucket(c);
  const wall = Math.trunc(monotonicNow(c));
  if (!timers.retainedNativePlaytimePaused && typeof timers.lastPlaytimeTick === 'number' && timers.lastPlaytimeTick) {
    timers.playtimeMs += Math.max(0, wall - timers.lastPlaytimeTick);
  }
  timers.lastPlaytimeTick = wall;
  timers.retainedNativePlaytimePaused = true;
  firePatch(c, 'ROP1-B132', 'gameStep:minimap-playtime-pause', { wall });
}

/**
 * @param {any} c
 * @param {any} token
 * @param {any} snap
 * @param {any} pending
 * @returns {void}
 */
function openPendingOwners(c, token, snap, pending) {
  const session = sessionOf(c);
  const timers = timersBucket(c);
  if (pending.quickOpenPending) {
    // This same Process admitted the old timer identity before its own
    // resume. Preserve native timer -> playtime -> key/open ordering.
    session?.nativeCursorInput?.takeKey();
    callLane(c, 'processQuickSaveOpen', token, { ...pending.quickOpenOwner, timer: timers.timerRun });
  }
  if (!pending.menuOpenPending) return;
  // Native Process continues Cursor_procCursor/procCamera after KeyProcess.
  session?.nativeCursorInput?.takeKey();
  if (pending.menuOpenOwner.kind === 'minimap') {
    const opened = minimapOf(c)?.open?.({ paint: false });
    noteMinimapPlaytimeOpen(c, opened);
    return;
  }
  callLane(c, 'commitNativeMenuOpen', pending.menuOpenOwner.tab, false, false);
}

/**
 * EventMgr_Render checks its stored point before tickEvent/tickTextBox
 * (0x39744 -> 0x396a8). renderGame below is already after that service.
 * @param {any} c
 * @param {any} token
 * @param {any} snap
 * @returns {void}
 */
function handleNativeEventPoint(c, token, snap) {
  const session = sessionOf(c);
  const point = session?.nativeEventPoint;
  if (!point) return;
  const current = point.request === token && point.mapId === snap.mapId && point.run === session.game
    && !isRoomIdle(snap) && !['loader', 'select', 'minigame', 'gameover', 'credits', 'blocked'].includes(snap.wait);
  if (!current) {
    session.nativeEventPoint = null;
    return;
  }
  if (paintBusy(c)) return;
  // MainFrame_setTouchPoint 0x4df20/0x4df24 latches before hit testing;
  // EventMgr_checkTouchPoint 0x357b4/0x357b8 clears it after one dispatch.
  session.nativeEventPoint = null;
  // S06-01 follow-up: the opcode-20 yield frame follows the painter —
  // drawn only for the pending, non-retired kept choice textbox.
  const zoneSnap = session.snapshot();
  const pendingYieldTextbox = session?.gamePack?.id === 1 && zoneSnap.wait === 'yieldTo'
    && session.yieldTo?.op === 20 && zoneSnap.dialogue != null;
  const pagesCache = screenBucket(c).pagesCache;
  const retiredYieldTextbox = pendingYieldTextbox && pagesCache != null
    && pagesCache.textbox === session.dialogue && pagesCache.nativeTextboxRetired === true;
  const verdict = callLane(c, 'eventZoneTapDecision', point, zoneSnap, 1, {
    yieldSkipDrawn: Boolean(pendingYieldTextbox && !retiredYieldTextbox),
  });
  if (verdict === 'dismiss-popup') callLane(c, 'dismissPopupOfType', snap.popup?.type ?? 2);
  else if (verdict === 'start-skip') session.setSkipEvent(true);
  else if (verdict !== 'consume') callLane(c, 'advanceInput');
}

/**
 * @param {any} c
 * @param {any} token
 * @param {any} snap
 * @returns {void}
 */
function serviceRoomInputs(c, token, snap) {
  // The cursor lane reports whether a queued key actually reached room
  // direction/command processing in this call; only that delivery can
  // have opened an event (an immediate investigation) and changed the
  // session state since the pre-tick snapshot.
  const cursorDelivered = callLane(c, 'processNativeCursorInput') === true;
  const session = sessionOf(c);
  // Native room-BGM eligibility is the live state after that delivery:
  // opening an event postpones the same-index reload reserve until a
  // genuinely idle room Process, instead of consuming it behind the new
  // dialogue. Pay for the fresh snapshot only on a delivered Pack-1 idle
  // room (the one case whose eligibility can drop); every other tick —
  // no input queued, event-owned, or another pack — keeps the pre-tick
  // snapshot, so idle ticks never snapshot redundantly.
  let liveSnap = snap;
  if (cursorDelivered && session?.gamePack?.id === 1 && isRoomIdle(snap)
    && typeof session.snapshot === 'function') {
    const fresh = session.snapshot();
    if (fresh && typeof fresh === 'object') liveSnap = fresh;
  }
  if (session?.gamePack?.id === 1 && liveSnap?.wait !== 'loader') {
    const roomProcess = isRoomIdle(liveSnap);
    callLane(c, 'serviceNativeMapBgm', token, roomProcess);
    // A room input can install EventMgr before this frame's Render.
    if (roomProcess && session.wait !== null && session.wait !== 'loader') {
      callLane(c, 'serviceNativeMapBgm', token);
    }
  }
  if (session?.gamePack?.id === 1) handleNativeEventPoint(c, token, snap);
  if (session?.gamePack?.id === 1) callLane(c, 'consumeNativeChoicePoint');
}

/**
 * GMenuFrame_OnMsgGameMenu(1) 0x3b2b8 -> GMenuFrame_SetElementFunc 0x3af28
 * only installs GMenuFrame_Render 0x3b484 for the next 50 ms tick; state side
 * effects stay on the tap tick; only the first composition moves.
 * @param {any} c
 * @param {any} token
 * @param {any} tickSession
 * @param {any} choiceMenuOpen
 * @returns {(() => void) | null}
 */
function makeChoiceMenuCommit(c, token, tickSession, choiceMenuOpen) {
  if (choiceMenuOpen === null) return null;
  return () => {
    const owner = hostState(c)?.choice?.choiceOwner;
    if (choiceMenuOpen.request !== token || token !== requestOf(c)
      || c?.gate?.isCurrent?.(token) !== true || sessionOf(c) !== tickSession || haltOf(c)
      || screenOf(c) !== 'game' || nativeMenuIsOpen(c)
      || owner?.session !== sessionOf(c) || owner?.id !== choiceMenuOpen.ownerId) return;
    let phase = null;
    try {
      phase = owner.controller.snapshot().phase;
    } catch {
      phase = null;
    }
    if (phase !== 9) return;
    callLane(c, 'commitNativeMenuOpen', choiceMenuOpen.tab, choiceMenuOpen.refMode, false);
  };
}

/**
 * @param {any} c
 * @param {any} s
 * @param {any} snap
 * @returns {void}
 */
function captureChoiceTick(c, s, snap) {
  const session = s.session;
  const pack1 = session?.gamePack?.id === 1;
  s.dialogueAtTickStart = session.dialogue;
  s.eventAtTickStart = snap.status === 'waiting' ? snap.mapId : null;
  s.dialogueServiceAtTickStart = session.nativeDialogueServiceCount;
  s.choiceOwner = hostState(c)?.choice?.choiceOwner ?? null;
  s.choiceMenuOpen = pack1 && s.choiceOwner ? (s.choiceOwner.pendingMenuOpen ?? null) : null;
  if (s.choiceMenuOpen) s.choiceOwner.pendingMenuOpen = null;
}

/**
 * @param {any} s
 * @param {any} snap
 * @returns {any}
 */
function closingChoiceState(s, snap) {
  const owner = s.session?.gamePack?.id === 1 && snap.wait === 'select' && snap.select?.confirmed === true
    ? s.choiceOwner : null;
  if (owner?.session !== s.session || owner.id !== snap.select?.id) return null;
  return { owner, state: owner.controller.snapshot() };
}

/**
 * EventMgr_tickMovie 0x37d44..0x37d60 retires op50/51 when phase0 makes
 * isSelectPopup false, before EventMgr_Render's skip paint gate (0x396a8).
 * @param {any} c
 * @param {any} s
 * @param {any} snap
 * @returns {boolean}
 */
function runSessionTick(c, s, snap) {
  const session = s.session;
  const closing = closingChoiceState(s, snap);
  try {
    if (closing && closing.state?.id === closing.owner.id && closing.state.phase === 0
      && closing.state.closed === false && closing.state.detached === false) {
      session.finishSelectResume(closing.owner.id);
      // EventMgr_tickMovie 0x37d50..0x37d60 retains the textbox until
      // opcode20's next-frame endEvent (0x395b8).
      if (session.wait === 'yieldTo' && session.yieldTo?.op === 20) {
        session.dialogue = s.dialogueAtTickStart;
      }
      s.choiceResume = { selectId: closing.owner.id, textbox: s.dialogueAtTickStart };
    } else {
      session.tick();
    }
  } catch (error) {
    pauseGameStep(c, error, s.token);
    return false;
  }
  return s.session === s.tickSession && c?.gate?.isCurrent?.(s.token) === true;
}

/**
 * @param {any} c
 * @param {any} s
 * @param {any} snap
 * @returns {boolean}
 */
function tickRoomSession(c, s, snap) {
  captureChoiceTick(c, s, snap);
  if (!runSessionTick(c, s, snap)) return false;
  const effects = s.session.drainEffects();
  callLane(c, 'processEffects', effects, s.token);
  if (s.session !== s.tickSession || c?.gate?.isCurrent?.(s.token) !== true) return false;
  s.effects = effects;
  return true;
}

/**
 * @param {any} c
 * @param {any} s
 * @returns {boolean}
 */
function drainRoomEffects(c, s) {
  const session = s.session;
  const pack1 = session?.gamePack?.id === 1;
  const snap = session.snapshot();
  s.snap = snap;
  s.nativeDialogueServiced = pack1 && session.nativeDialogueServiceCount !== s.dialogueServiceAtTickStart;
  const loaderBoundaries = pack1
    ? s.effects.filter(/** @param {any} effect */ (effect) => effect?.type === 'frameBoundary' && effect.owner === 'loader') : [];
  s.loaderBoundary = loaderBoundaries.at(-1);
  s.loaderRetired = s.loaderBoundary?.phase === 'retired';
  const loop = frameLoopOf(c);
  if (pack1 && loop?.nativeTimer
    && loaderBoundaries.some(/** @param {any} boundary */ (boundary) => boundary.phase === 'initialized' && [6, 7].includes(boundary.kind))) {
    loop.nativeTimer.period = gameTickMsOf(c); // LoadFrame_Finalize0x4d694
  }
  sessionBucket(c).lastSnap = snap;
  if (snap.error || snap.wait === 'blocked') {
    pauseGameStep(c, snap.error ? wrapHaltError(snap.error) : new Error('세션이 차단되었습니다.'), s.token);
    return false;
  }
  return true;
}

/**
 * @param {any} c
 * @param {any} s
 * @returns {{ handled: boolean, result: any }}
 */
function handleMinigameWait(c, s) {
  const snap = s.snap;
  if (snap.wait !== 'minigame' || hostState(c)?.minigame?.mg) return { handled: false, result: undefined };
  if (s.miniLoaderAtTickStart) {
    const boundary = s.loaderBoundary;
    if (boundary?.phase !== 'initialized' || boundary.kind !== 8
      || boundary.destinationRenderOwner !== 'minigame'
      || boundary.originMapId !== snap.mapId
      || boundary.miniId !== snap.pendingRequest?.id) {
      pauseGameStep(c, new GameHaltError({ message: '미니게임 로더 초기화 영수증이 일치하지 않습니다.' }), s.token);
      return { handled: true, result: undefined };
    }
    // MainFrame_Process advances before LoadFrame_Process installs the mini
    // renderer. Advance that EXISTING outer tick once, before the initial
    // view paint; never inject phase1 or run an extra mini tick.
    advanceMainFrame(c, 'frame-loop:minigame'); // Approved ROP1-B234 (S18-V03): advance with the counter.
    minigameBucket(c).miniLoaderOwner = null;
  }
  // Typed pending minigame: mount the real pack view (room frozen).
  const loading = callLane(c, 'mountMinigame', snap.pendingRequest?.id);
  if (INSPECT) callLane(c, 'buildInspector');
  return { handled: true, result: loading };
}

/**
 * EventMgr_endEvent -> initTemp -> initTextBox resets MainFrame, then
 * EventMgr_Render returns without painting (@0x396ac..0x396cc).
 * @param {any} c
 * @param {any} s
 * @returns {{ handled: boolean, result: any }}
 */
function retireRoomFrame(c, s) {
  const session = s.session;
  const snap = s.snap;
  const eventRendered = s.loaderBoundary
    ? s.loaderBoundary.phase === 'initialized' && s.loaderBoundary.destinationRenderOwner === 'event'
    : s.eventAtTickStart !== null && s.eventAtTickStart === snap.mapId;
  const retiredEvent = eventRendered && snap.status === 'done' && isRoomIdle(snap);
  if (!retiredEvent && !s.loaderRetired) return { handled: false, result: undefined };
  const loop = frameLoopOf(c);
  if (retiredEvent && session.gamePack?.id === 1 && loop?.nativeTimer) {
    loop.nativeTimer.period = gameTickMsOf(c); // GameFrame_SetElementFunc0x3dbcc
  }
  if (retiredEvent && session.gamePack?.id === 1) audioOwnerOf(c)?.markNativeRoomReturn?.();
  resetMainFrame(c, 'frame-loop:room-return'); // Approved ROP1-B234 (S18-V03): reset with the counter.
  screenBucket(c).lastDialogueKey = null;
  resetPortraits(c);
  callLane(c, 'ensureTrack', trackKeyForSnap(snap), s.token);
  if (INSPECT) callLane(c, 'buildInspector');
  if (session.gamePack?.id === 1 && laneApi(c, 'nativeFrameLoadBarrier')) {
    const nativeLoad = callLane(c, 'nativeFrameLoadBarrier', session, s.token);
    if (nativeLoad) return { handled: true, result: nativeLoad };
  }
  return { handled: true, result: undefined };
}

/**
 * MainFrame_Process increments before the event owner. Only retiring an
 * existing textbox invokes initTextBox (@0x3746c/@0x37be8); the phase0 choice
 * arm only retires the opcode (0x37d50..0x37d60).
 * @param {any} c
 * @param {any} s
 * @returns {void}
 */
function advanceRoomCounters(c, s) {
  const session = s.session;
  const snap = s.snap;
  const resumedChoice = s.choiceResume !== null
    && s.choiceResume.textbox === s.dialogueAtTickStart
    && s.effects.some(/** @param {any} effect */ (effect) => effect?.type === 'selectResume'
      && effect.selectId === s.choiceResume.selectId);
  const retiredTextbox = s.dialogueAtTickStart != null && session.dialogue !== s.dialogueAtTickStart
    && !resumedChoice;
  // All 31 recovered ROP1 choices continue through opcode 20. Its actual
  // next-tick event replacement calls endEvent -> initTemp -> initTextBox.
  const replacedEvent = session.gamePack?.id === 1
    && s.effects.some(/** @param {any} effect */ (effect) => effect?.type === 'eventReplace' && effect.pending !== true);
  if (replacedEvent) {
    screenBucket(c).pagesCache = { key: null, pages: [] };
    s.replacedEvent = true;
  }
  // MainFrame_Process wraps only after the prior value exceeds 1000.
  const loaderCount = session.gamePack?.id === 1
    ? s.effects.filter(/** @param {any} effect */ (effect) => effect?.type === 'frameBoundary' && effect.owner === 'loader').length : 0;
  if (loaderCount > 0 || retiredTextbox || replacedEvent) {
    resetMainFrame(c, 'frame-loop:room-reset'); // Approved ROP1-B234 (S18-V03): reset with the counter.
  } else {
    advanceMainFrame(c, 'frame-loop:room'); // Approved ROP1-B234 (S18-V03): advance with the counter.
  }
  const dialogueKey = callLane(c, 'dialogueKeyOf', snap);
  if (dialogueKey !== screenBucket(c).lastDialogueKey
    || (snap.dialogue && session.dialogue !== s.dialogueAtTickStart)) {
    screenBucket(c).lastDialogueKey = dialogueKey;
    resetPortraits(c);
  }
  // Portrait steps remain post-paint and only when MainFrame %3==1.
  callLane(c, 'syncPlacedBank', snap);
}

/**
 * S24-03: pack 1 names a room only with the drawn banner text; cutscene maps
 * 100..118 never run Map_drawMapTitle 0x4f65c (opcode 28).
 * @param {any} c
 * @param {any} token
 * @param {any} snap
 * @param {any} s
 * @returns {void}
 */
function syncRoomLabels(c, token, snap, s) {
  const session = s.session;
  const screen = screenBucket(c);
  if (snap.mapId !== sessionBucket(c).lastMapId && c?.gate?.isCurrent?.(token) === true) {
    sessionBucket(c).lastMapId = snap.mapId;
    if (!s.nativeDialogueServiced) {
      screen.pageIndex = 0;
      screen.revealShown = 0;
    }
    if (session.gamePack?.id !== 1) {
      const title = callLane(c, 'mapTitleText', snap.mapId);
      callLane(c, 'notify', title
        ? `탐색 중: ${title}. 핫스팟을 터치하거나 방향키로 조사하세요.`
        : '이야기를 재생 중입니다. 터치/Enter/Space로 대사를 진행하세요.');
    }
  }
  if (session.gamePack?.id !== 1 || c?.gate?.isCurrent?.(token) !== true) return;
  const title = titleBucket(c);
  const isBanner = Number.isInteger(snap.titleCounter) && snap.titleCounter >= 1;
  if (isBanner) {
    const bannerName = callLane(c, 'mapTitleText', snap.mapId, { roomBanner: true });
    // S24-03: opcode 28 re-arming on the same map is a fresh banner.
    const prevBanner = Number.isInteger(title.lastTitleCounter) && title.lastTitleCounter >= 1
      && snap.titleCounter <= title.lastTitleCounter;
    if (bannerName && (title.lastTitleMapId !== snap.mapId || !prevBanner)) {
      callLane(c, 'notify', bannerName);
    }
  }
  title.lastTitleMapId = snap.mapId;
  title.lastTitleCounter = snap.titleCounter;
}

/**
 * isSelectPopup (0x35534) requires type 3 and phase > 0; a confirmed popup
 * still owns its textbox at phases 8..1.
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
function choiceTextboxActive(c, snap) {
  if (snap.wait !== 'select' || sessionOf(c)?.gamePack?.id !== 1) return false;
  const owner = callLane(c, 'syncChoiceOwner');
  if (!owner) return false;
  const phase = owner.controller.snapshot();
  return owner.session === sessionOf(c)
    && owner.id === snap.select?.id
    && phase?.id === snap.select?.id
    && phase.closed === false && phase.detached === false
    && Number.isInteger(phase.phase) && phase.phase > 0 && phase.phase <= 9;
}

/**
 * @param {any} c
 * @param {any} s
 * @returns {boolean}
 */
function serviceRoomReveal(c, s) {
  const snap = s.snap;
  if (s.nativeDialogueServiced) return true;
  if ((snap.wait !== 'dialogue' && !choiceTextboxActive(c, snap))
    || c?.gate?.isCurrent?.(s.token) !== true) return true;
  // Native typewriter: basic reveals one printable glyph per game tick
  // (spaces free); word mode reveals one word per tick.
  try {
    // Loader C0 ran in Process, before this frame's EventMgr Render. A
    // textbox already present there receives its first reveal now.
    const revealOwner = s.loaderBoundary?.phase === 'initialized'
      && s.loaderBoundary.dialogueReadyAtRenderStart === true
      ? s.session.dialogue : s.dialogueAtTickStart;
    if (callLane(c, 'tickDialogueReveal', snap, revealOwner)) {
      sessionBucket(c).lastSnap = s.session.snapshot();
      callLane(c, 'syncChrome');
    }
    return true;
  } catch (error) {
    pauseGameStep(c, error, s.token);
    return false;
  }
}

/**
 * @param {any} c
 * @param {any} s
 * @param {(() => void) | null} commitChoiceMenu
 * @returns {any}
 */
function paintRoomStep(c, s, commitChoiceMenu) {
  const session = s.session;
  const receipt = s.nativeDialogueServiced ? {
    session, request: s.token, service: session.nativeDialoguePaintReceipt,
  } : null;
  if (session.gamePack?.id === 1 && minimapIsOpen(c)) {
    return minimapOf(c)?.repaint?.();
  }
  if (session.gamePack?.id === 1 && laneApi(c, 'nativeFrameLoadBarrier')) {
    // GameFrame_TimerOn 0x3d184 and onMsgLoadMap 0x50c20 load inside this
    // guest callback; the browser decode is async, so hold the presentation
    // of the continuation until the owning frame's loads settle.
    const nativeLoad = callLane(c, 'nativeFrameLoadBarrier', session, s.token);
    if (nativeLoad) {
      const present = () => {
        if (session !== s.tickSession || c?.gate?.isCurrent?.(s.token) !== true) return undefined;
        return callLane(c, 'renderGame', s.token, receipt, true);
      };
      const painted = nativeLoad.then(present, present);
      if (commitChoiceMenu === null) return painted;
      return painted.then(/** @param {any} value */ (value) => { commitChoiceMenu(); return value; });
    }
  }
  const painted = callLane(c, 'renderGame', s.token, receipt, true);
  if (commitChoiceMenu === null) return painted;
  if (!painted || typeof painted.then !== 'function') {
    // Source-extracted audit hosts may replace renderGame with a synchronous
    // paint double; the production renderGame is async.
    commitChoiceMenu();
    return painted;
  }
  return painted.then(/** @param {any} value */ (value) => {
    commitChoiceMenu();
    return value;
  });
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {any}
 */
function beginGameStep(c, token) {
  if (c?.gate?.isCurrent?.(token) !== true) return null;
  // A barrier from a replaced session/request must not delay this frame.
  if (laneApi(c, 'dropStaleNativeFrameLoad')) callLane(c, 'dropStaleNativeFrameLoad', sessionOf(c), token);
  const s = createStepState(c, token);
  if (!s.session) return null;
  const snap = s.session.snapshot();
  if (snap.wait === 'gameover' || snap.wait === 'credits') return null; // terminal owner drives
  if (snap.error || snap.wait === 'blocked') {
    pauseGameStep(c, snap.error ? wrapHaltError(snap.error) : new Error('세션이 차단되었습니다.'), token);
    return null;
  }
  s.miniLoaderAtTickStart = s.session.gamePack?.id === 1 && s.session.pendingLoader?.kind === 8
    ? s.session.pendingLoader : null;
  if (s.miniLoaderAtTickStart && !ensureMiniLoaderOwns(c, token, snap)) return null;
  s.snap = snap;
  return s;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function nonPack1ResumeIdle(c) {
  return !pausedOf(c) && !hostState(c)?.minigame?.mg
    && !nativeMenuIsOpen(c)
    && callLane(c, 'quickSaveOwnsInput') !== true
    && callLane(c, 'frameErrorOwnsGameplay') !== true;
}

/**
 * One game-logic tick + one composed render for the current request.
 * @param {any} c
 * @param {number} token
 * @returns {any}
 */
function gameStepFor(c, token) {
  const s = beginGameStep(c, token);
  if (!s) return undefined;
  const snap = s.snap;
  const pending = validatePendingOwners(c, token, snap);
  resumeGameClocks(c, token, snap, pending);
  openPendingOwners(c, token, snap, pending);
  serviceRoomInputs(c, token, snap);
  if (!tickRoomSession(c, s, snap)) return undefined;
  if (!drainRoomEffects(c, s)) return undefined;
  const mini = handleMinigameWait(c, s);
  if (mini.handled) return mini.result;
  const retired = retireRoomFrame(c, s);
  if (retired.handled) return retired.result;
  // Preserve other packs' existing post-tick checkpoint-resume contract.
  if (s.session.gamePack?.id !== 1 && isRoomIdle(s.snap) && !timersBucket(c).timerRun.running
    && timersBucket(c).timerRun.remainingMs > 0 && nonPack1ResumeIdle(c)) {
    callLane(c, 'resumeTimer');
  }
  advanceRoomCounters(c, s);
  syncRoomLabels(c, token, s.snap, s);
  if (!serviceRoomReveal(c, s)) return undefined;
  callLane(c, 'ensureTrack', trackKeyForSnap(s.snap), token);
  // Opcode20 returns zero from tickEvent after replacing the event; keep the
  // initialized new textbox, but hold the previous framebuffer.
  if (s.replacedEvent) return undefined;
  const commitChoiceMenu = makeChoiceMenuCommit(c, token, s.tickSession, s.choiceMenuOpen);
  return paintRoomStep(c, s, commitChoiceMenu);
}
