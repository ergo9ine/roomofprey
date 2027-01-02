// @ts-check
/**
 * Pack-1 (`검은방`) Wave 4 Option-A lane: secondary menus and notebook host.
 *
 * Extracted program slices (former `src/app.js`):
 * - L4876-L5843  secondary native leaves (char/keyword/options/quit/help)
 * - L6351-L6717  help mount steps, cancel/return routing, bounded loaders
 * - L7850-L8046  retained render points and the secondary plan builder
 * - L8350-L8448  minimap toggle decision + hotspot item-use predicate
 * - L11739-L14346 notebook/bag/item/combine/transfer host, menu preflight,
 *   synchronous composition commit, and the accessible menu layer
 *
 * Contract:
 * - `installRop1MenusSecondaryLane(c)` binds every stateful seam onto
 *   `c.api`; cross-lane calls go through `c.api.<fn>` with optional
 *   chaining so a partially installed lane set stays inert, never throws.
 * - `c.state.secondary` owns the live leaf/mount; `c.state.menu` owns the
 *   notebook layer, pending points and arming; `c.state.acquire` owns the
 *   menu result queue. Every temporary keeps its original app.js name.
 * - PatchPolicy is resolved with `rop1PatchEnabled(c, id)`; telemetry is
 *   emitted with `rop1FirePatch(c, id, site, detail, visual)` only while
 *   the exact canonical id is enabled. Under `strict-original` no
 *   `patchFired` event is emitted and the native ARM32 branch runs.
 */

import {
  ActiveLaneRegistry,
  MENU_IMAGE_LOAD_CONCURRENCY,
  createRop1HostState,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1PolicyOf,
  rop1WallNow,
  registerRop1LaneApi,
} from './state.js';

import { groupChildren } from '../../../resources/assets.js';
import { getRtcm } from '../../../resources/native-menu-text.js';
import {
  getItemDsc,
  getItemName,
  getProfileName,
  getProfileSex,
  getProfileSkill,
  getUiText,
} from '../../../resources/catalogs.js';
import { isUnconfirmedChoiceSnapshot, shortMenuLeafFor } from '../domain/native-choice-state.js';
import {
  armCombineSlot,
  clearMenuTuple,
  combineItems,
  discardPopupArmedTuple,
  disassembleItem,
  inspectItem,
  isRoomIdle,
  listInventory,
  markKeywordRead,
  openTransferSlot,
  pickUseSlot,
  restorePopupArmedTuple,
  savePopupArmedTuple,
  transferItemTo,
  unlockedCharacters,
} from '../application/player-actions.js';
import { GameHaltError } from '../application/vm.js';
import { paintNativeAlphaRect } from '../../../platform/classic/native-alpha.js';
import { drawLaidOutPage, layoutText } from '../../../platform/classic/text.js';
import { directionParts } from '../../../resources/sprites.js';
import {
  NATIVE_MENU,
  choiceTabAvailable,
  inCancel,
  inOverviewContent,
  menuQueueEntryValid,
  mountNativeMenuLayer,
  overviewTabAt,
  popupAt,
  resolveMenuAction,
  slotAt,
  slotPos,
} from '../presentation/ui/native-menu.js';
import {
  describeNativeMenuDraw,
  paintNativeMenu,
  validateNativeMenuAssets,
} from '../presentation/render/native-menu.js';
import {
  commonNoticeFrame,
  describeCommonNoticeDraw,
  paintCommonNotice,
} from '../presentation/render/native-common-notice.js';
import {
  describeAcquisitionDraw,
} from '../presentation/ui/native-acquisition.js';
import { acquisitionFramePhase, paintAcquisition } from '../presentation/render/native-acquisition.js';
import {
  advanceOwner,
  buildCharacterRows,
  buildKeywordEnabledIds,
  characterDetailKey,
  characterListKey,
  characterListTouch,
  createCharacterDetail,
  createCharacterList,
  createHelpMenu,
  createKeywordDetail,
  createKeywordMenu,
  createMenuOwner,
  createOptionsMenu,
  createQuitMenu,
  helpKey,
  helpRenderCached,
  helpTouch,
  isLiveFor,
  keywordDetailKey,
  keywordTouch,
  keywordKey,
  mountCharacterDetail,
  mountCharacterList,
  mountHelpMenu,
  mountKeywordDetail,
  mountKeywordMenu,
  mountOptionsMenu,
  mountQuitMenu,
  optionsKey,
  optionsTouch,
  quitKey,
  quitTouch,
  restampState,
  scrollBarHalfRects,
} from '../presentation/ui/native-secondary-menu.js';
import {
  characterDetailPlan,
  characterListPlan,
  helpPlan,
  keywordDetailComposedPlan,
  keywordDetailPlan,
  keywordMenuPlan,
  optionsPlan,
  paintPlan,
  quitMenuPlan,
} from '../presentation/render/native-secondary-menu.js';
import {
  buildCharacterOverviewOps,
  buildKeywordOverviewOps,
  buildOptionsOverviewOps,
  captureCharLeafForOverview,
  captureKeywordLeafForOverview,
  overviewCommitValid,
  overviewFullInitialize,
  overviewKeyboardTabChange,
  paintOverviewPreview,
  secondaryTabIconDecision,
  validateOverviewArt,
} from '../presentation/render/native-menu-overview.js';
import {
  acquisitionToDrawList,
  commonNoticeToDrawList,
  notebookPlanToDrawList,
} from '../presentation/render/index.js';

export { MENU_IMAGE_LOAD_CONCURRENCY };

/** Last installed lane context registry, so legacy standalone exports keep working. */
/** @type {ActiveLaneRegistry<any>} */
const MENU_LANES = new ActiveLaneRegistry();

/** Native leaf tab strip entries (`GMenuFrame` icon list, 5 icons). */
const LEAF_TAB_COUNT = 5;
/** Ordinary overview icon rows (`GMenuFrame` tab list, 5 icons). */
const OVERVIEW_TAB_ROWS = Object.freeze([0, 1, 2, 3, 4]);
/** Choice-reference rows: bag0/options3/quit4 stay locked either way. */
const CHOICE_REF_TAB_ROWS = Object.freeze([1, 2]);
/** Notebook cadence (`GMenuFrame_Initialize` 0x3b260 sets 50 ms). */
const MENU_CADENCE_MS = 50;
/** Labels whose actions stay legal while the notebook owns input. */
const MENU_ACTION_ALLOW = new Set(['use-select', 'transfer', 'char-select', 'combine', 'disassemble']);

// ---------------------------------------------------------------------------
// Policy + read-only context access
// ---------------------------------------------------------------------------

/**
 * Resolve the effective PatchPolicy for this lane.
 * @param {any} c
 * @returns {any}
 */
function lanePolicyOf(c) {
  try {
    return rop1PolicyOf(c);
  } catch {
    /* expected: detached harnesses may not expose an active policy */
    return null;
  }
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
 * @param {any} c
 * @returns {any}
 */
function stateOf(c) {
  return c?.state ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function secondaryBucket(c) {
  return stateOf(c)?.secondary ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function menuBucket(c) {
  return stateOf(c)?.menu ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function optionsBucket(c) {
  return stateOf(c)?.options ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function acquireBucket(c) {
  return stateOf(c)?.acquire ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function timersBucket(c) {
  return stateOf(c)?.timers ?? null;
}

/**
 * Playtime wall-clock sample: an injected/real perf clock wins; the native
 * touch clock and finally the host wall clock are the no-perf fallbacks.
 * @param {any} c
 * @returns {number}
 */
function playtimeNow(c) {
  const injected = c?.runtime?.perfNow ?? c?.ports?.perfNow ?? c?.performance?.now;
  const hasGlobalPerf = typeof performance !== 'undefined' && performance
    && typeof performance.now === 'function';
  if (typeof injected === 'function' || hasGlobalPerf) return Math.trunc(rop1PerfNow(c));
  const clock = c?.api?.gameTouchClock;
  return Math.trunc(typeof clock === 'function' ? clock() : rop1WallNow(c));
}

/**
 * @param {any} c
 * @returns {any}
 */
function catalogsOf(c) {
  return stateOf(c)?.assets?.catalogs ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function sessionOf(c) {
  return stateOf(c)?.session?.session ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function lastSnapOf(c) {
  return stateOf(c)?.session?.lastSnap ?? null;
}

/**
 * @param {any} c
 * @returns {number}
 */
function requestOf(c) {
  return stateOf(c)?.session?.request ?? 0;
}

/**
 * @param {any} c
 * @returns {string}
 */
function screenOf(c) {
  return stateOf(c)?.screen?.screen ?? 'loading';
}

/**
 * Live pack id (the shared host installs this lane for Pack 1; ports keep
 * a safe Pack-1 default so detached harnesses do not crash).
 * @param {any} c
 * @returns {number}
 */
function packIdOf(c) {
  const direct = stateOf(c)?.session?.gamePackId;
  if (Number.isInteger(direct)) return direct;
  const pack = c?.ports?.gamePack ?? c?.runtime?.gamePack ?? c?.api?.gamePack?.();
  const id = pack?.id;
  return Number.isInteger(id) ? id : 1;
}

/**
 * Resolve the owner document from an injected boot handle or the global.
 * @param {any} c
 * @returns {any}
 */
function docOf(c) {
  const injected = c?.doc ?? c?.document ?? c?.runtime?.document ?? null;
  if (injected) return injected;
  try {
    return typeof document !== 'undefined' ? document : null;
  } catch {
    /* expected: headless harnesses may not expose a global document */
    return null;
  }
}

/**
 * Resolve a shared owner handle from the lane API, ports, or runtime.
 * @param {any} c
 * @param {string} key
 * @returns {any}
 */
function ownerOf(c, key) {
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
  const fromPorts = c?.[key] ?? c?.runtime?.[key] ?? c?.ports?.[key];
  if (typeof fromPorts === 'function') return fromPorts();
  return fromPorts ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function nativeMenuOf(c) {
  return ownerOf(c, 'nativeMenu');
}

/**
 * @param {any} c
 * @returns {any}
 */
function minimapOf(c) {
  return ownerOf(c, 'minimapController');
}

/**
 * @param {any} c
 * @returns {any}
 */
function paintOwnerOf(c) {
  return ownerOf(c, 'paintOwner');
}

/**
 * @param {any} c
 * @returns {any}
 */
function audioOwnerOf(c) {
  return ownerOf(c, 'audioOwner');
}

/**
 * Resolve the frame-loop handle without invoking it: production registers
 * `frameLoop` as a callable function object carrying `.nativeKeyCallback`
 * and friends, so an `ownerOf(...)` style call would tick the loop instead
 * of returning the handle.
 * @param {any} c
 * @returns {any}
 */
function frameLoopOf(c) {
  return c?.api?.frameLoop ?? c?.frameLoop ?? c?.runtime?.frameLoop ?? c?.ports?.frameLoop ?? null;
}

/**
 * @param {any} c
 * @param {string} text
 * @param {string} [channel]
 * @returns {void}
 */
function notifyLane(c, text, channel) {
  const notify = c?.api?.notify;
  if (typeof notify === 'function') {
    notify(text, channel);
    return;
  }
  const port = c?.ports?.notify;
  if (typeof port === 'function') port(text, channel);
}

/**
 * @param {any} c
 * @returns {void}
 */
function syncChromeLane(c) {
  c?.api?.syncChrome?.();
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
function requestMenuPaintLane(c, token) {
  c?.api?.requestMenuPaint?.(token);
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
function requestTitlePaintLane(c, token) {
  c?.api?.requestTitlePaint?.(token);
}

/**
 * @param {any} c
 * @returns {void}
 */
function unlockAudioLane(c) {
  c?.api?.unlockAudio?.();
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
function eventLogicalPointLane(c, event) {
  const fn = c?.api?.eventLogicalPoint;
  return typeof fn === 'function' ? fn(event) : null;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function nativeTitleReturnOwnsInputLane(c) {
  const fn = c?.api?.nativeTitleReturnOwnsInput;
  return typeof fn === 'function' ? fn() === true : false;
}

// ---------------------------------------------------------------------------
// Pure decisions (exported standalone; no host state)
// ---------------------------------------------------------------------------

/**
 * Native key-code mapping for the single current owner.
 * @param {string} action
 * @returns {number | null}
 */
export function secondaryKeyCode(action) {
  if (action === 'up') return 2;
  if (action === 'down') return 8;
  if (action === 'left') return 4;
  if (action === 'right') return 6;
  if (action === 'confirm') return 5;
  if (action === 'cancel') return -16;
  return null;
}

/**
 * Pure return-stack decision for a secondary close reason + return target.
 * @param {any} returnTo
 * @param {string} reason
 * @returns {{ action: string, sel?: number }}
 */
export function resolveSecondaryReturn(returnTo, reason) {
  const ret = returnTo ?? { type: 'overview' };
  if (reason === 'quit-menu' || ret.type === 'quit') {
    return {
      action: 'reopen-quit',
      sel: ret.type === 'quit' && Number.isInteger(ret.sel) ? ret.sel : 0,
    };
  }
  if (reason === 'title-main' || ret.type === 'title-main') return { action: 'close-title' };
  return { action: 'close-overview' };
}

/**
 * Bounded parallel image-group loader for cold-network menu paths.
 * Starts at most `limit` loads at once, retains exact input order, maps
 * per-child failures to null, and passes missing groups through as null.
 * @param {any} items
 * @param {(item: any, index: number) => Promise<any>} loadOne
 * @param {number} [limit]
 * @returns {Promise<Array<any> | null>}
 */
export async function loadMenuImagesBounded(items, loadOne, limit = MENU_IMAGE_LOAD_CONCURRENCY) {
  if (!items) return null;
  const list = Array.isArray(items) ? items : [...items];
  const out = new Array(list.length);
  if (list.length === 0) return out;
  const cap = Number.isInteger(limit) && limit > 0 ? limit : MENU_IMAGE_LOAD_CONCURRENCY;
  const workers = Math.max(1, Math.min(cap, list.length));
  let next = 0;
  /**
   * @returns {Promise<void>}
   */
  async function run() {
    while (true) {
      const index = next;
      next += 1;
      if (index >= list.length) return;
      try {
        out[index] = await loadOne(list[index], index);
      } catch {
        out[index] = null;
      }
    }
  }
  const pending = [];
  for (let w = 0; w < workers; w += 1) pending.push(run());
  await Promise.all(pending);
  return out;
}

/**
 * Shared minimap toggle decision (button + key paths). An open modal may
 * always close; opening additionally requires in-game without a mounted
 * minigame, the ordinary room-idle owner, and the `minimap` key context.
 * @param {{ inGame?: boolean, hasMg?: boolean, minimapOpen?: boolean, transferOpen?: boolean, selecting?: boolean, idle?: boolean }} [input]
 * @param {((action: string, context: any) => boolean) | null} [keyContext]
 * @returns {boolean}
 */
export function minimapToggleDecision(
  { inGame = false, hasMg = false, minimapOpen = false, transferOpen = false, selecting = false, idle = false } = {},
  keyContext = null,
) {
  if (minimapOpen) return true; // close always allowed
  if (!inGame || hasMg) return false;
  if (!idle) return false; // GameFrame (room-idle) owner only
  if (typeof keyContext === 'function') return keyContext('minimap', { transferOpen, selecting });
  return !transferOpen && !selecting;
}

/**
 * Hotspot-tap mode decision: an item tap enters item-use mode only while
 * use mode is armed.
 * @param {any} armedSlot
 * @param {any} useArmed
 * @returns {boolean}
 */
export function tapUsesItem(armedSlot, useArmed) {
  return armedSlot !== null && armedSlot !== undefined && useArmed === true;
}

/**
 * Pure composition coordinator: preflight (may pend; never touches visible
 * pixels), then the room base, then the synchronous commit.
 * @param {{ preflight?: () => Promise<any>, renderRoom?: (prepared: any) => Promise<any>, commit?: (prepared: any) => any }} [ports]
 * @returns {Promise<string>}
 */
export async function composeMenuFrame({ preflight, renderRoom, commit } = {}) {
  if (typeof preflight !== 'function' || typeof renderRoom !== 'function' || typeof commit !== 'function') {
    throw new TypeError('composeMenuFrame: preflight/renderRoom/commit required');
  }
  const pre = await preflight();
  if (!pre || pre.status !== 'ready') return pre && pre.status ? pre.status : 'stale';
  const room = await renderRoom(pre.prepared);
  if (room === true) return commit(pre.prepared);
  if (room === 'halt') return 'halt';
  return 'stale';
}

// ---------------------------------------------------------------------------
// Snapshot and catalog helpers
// ---------------------------------------------------------------------------

/**
 * Decode a packed 2-bit MSB-first VM bank (char/keyword) into per-id
 * states 0..3. Sparse VM banks grow, so missing bytes decode as 0.
 * @param {any} packed
 * @param {number} length
 * @returns {Array<number>}
 */
function decodePacked2(packed, length) {
  const out = new Array(length).fill(0);
  for (let id = 0; id < length; id += 1) {
    const raw = Array.isArray(packed) ? packed[id >> 2] : undefined;
    const byte = Number.isInteger(raw) ? raw & 0xff : 0;
    out[id] = (byte >>> (6 - 2 * (id & 3))) & 3;
  }
  return out;
}

/**
 * Exact t/RTCM bank for plan labels (never invented).
 * @returns {Array<string>}
 */
function secondaryRtcm() {
  const out = [];
  for (let i = 0; i < 15; i += 1) out.push(getRtcm(i));
  return out;
}

/**
 * Exact catalog RTGM labels for the QuitMenu rows (RTGM0..3).
 * @param {any} c
 * @returns {Array<string>}
 */
function quitRowLabels(c) {
  const catalogs = catalogsOf(c);
  if (!catalogs) throw new Error('secondary host: catalogs required');
  return [0, 1, 2, 3].map((id) => getUiText(catalogs, id));
}

/**
 * @param {any} c
 * @returns {any}
 */
function currentProfileLane(c) {
  const fn = c?.api?.currentProfileSafe;
  if (typeof fn === 'function') return fn();
  return stateOf(c)?.session?.profile ?? null;
}

/**
 * @param {any} c
 * @param {any} values
 * @returns {Array<number>}
 */
function sanitizeProfileOptions(c, values) {
  const fn = c?.api?.sanitizeOptionValues;
  if (typeof fn === 'function') return fn(values);
  const v = Array.isArray(values) ? [...values] : [];
  while (v.length < 5) v.push(0);
  const clamp = /** @param {any} n @param {any} lo @param {any} hi @returns {any} */ (n, lo, hi) => {
    const k = Number.isInteger(n) ? n : lo;
    return Math.min(hi, Math.max(lo, k));
  };
  return [clamp(v[0], 0, 5), v[1] === 0 ? 0 : 1, v[2] === 0 ? 0 : 1, clamp(v[3], 0, 4), v[4] === 1 ? 1 : 0];
}

/**
 * @param {any} c
 * @param {Array<any>} banks
 * @returns {Array<number>}
 */
function unionEndings(c, ...banks) {
  const fn = c?.api?.unionEndingBytes;
  if (typeof fn === 'function') return fn(...banks);
  const out = [0, 0, 0];
  for (const bank of banks) {
    if (!Array.isArray(bank)) continue;
    for (let i = 0; i < 3; i += 1) {
      const byte = bank[i];
      if (Number.isInteger(byte)) out[i] = (out[i] | (byte & 0xff)) & 0xff;
    }
  }
  return out;
}

/**
 * @param {any} c
 * @returns {Array<number>}
 */
function liveVmEndings(c) {
  const fn = c?.api?.liveVmEndingBytes;
  if (typeof fn === 'function') return fn();
  try {
    const session = sessionOf(c);
    if (session) return [...(session.getProfile()?.endings ?? [0, 0, 0])];
  } catch {
    /* expected: a halted session may reject profile reads */
  }
  return [0, 0, 0];
}

/**
 * Frozen in-game source banks for one secondary opening.
 * @param {any} c
 * @returns {any}
 */
function secondarySourceIngame(c) {
  const session = sessionOf(c);
  const snap = session && !stateOf(c)?.session?.halt ? session.snapshot() : lastSnapOf(c);
  if (!snap || !snap.switches) throw new Error('secondary host: no live snapshot');
  const prof = currentProfileLane(c);
  return {
    charStates: Object.freeze(decodePacked2(snap.switches.char, 25)),
    keywordStates: Object.freeze(decodePacked2(snap.switches.keywords, 80)),
    options: Object.freeze(sanitizeProfileOptions(c, prof?.options)),
    endings: Object.freeze(unionEndings(c, prof?.endings, liveVmEndings(c))),
  };
}

/**
 * Fresh keyword plan context (frozen ids, live states for read marks).
 * @param {any} c
 * @returns {any}
 */
function keywordPlanContext(c) {
  const session = sessionOf(c);
  const snap = session && !stateOf(c)?.session?.halt ? session.snapshot() : lastSnapOf(c);
  return {
    keywordStates: decodePacked2(snap?.switches?.keywords, 80),
    catalogs: catalogsOf(c),
    packId: packIdOf(c),
  };
}

/**
 * @param {any} c
 * @param {string} name
 * @returns {Array<any>}
 */
function childItemsOf(c, name) {
  const manifest = stateOf(c)?.assets?.manifest;
  if (!manifest) throw new Error(`native secondary art unavailable: manifest (${name})`);
  return groupChildren(manifest, name).map(/** @param {any} image @returns {any} */ (image) => ({ url: image.src, format: image.format }));
}

/**
 * Number of p/RMPF portrait children (index bound for details).
 * @param {any} c
 * @returns {number}
 */
function portraitChildCount(c) {
  try {
    return childItemsOf(c, 'p/RMPF').length;
  } catch {
    return 0;
  }
}

/**
 * @param {any} c
 * @param {number} id
 * @param {string} fallback
 * @returns {string}
 */
function menuUiText(c, id, fallback = '') {
  try {
    const catalogs = catalogsOf(c);
    if (!catalogs) return fallback;
    return getUiText(catalogs, id);
  } catch {
    return fallback;
  }
}

/**
 * @param {any} c
 * @returns {Array<any>}
 */
function menuRecipients(c) {
  try {
    const session = sessionOf(c);
    const snap = session && !stateOf(c)?.session?.halt ? session.snapshot() : lastSnapOf(c);
    const catalogs = catalogsOf(c);
    if (!snap || !catalogs) return [];
    return unlockedCharacters(snap, catalogs);
  } catch {
    return [];
  }
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function menuTransferDisabled(c) {
  const menu = nativeMenuOf(c);
  const session = sessionOf(c);
  if (session?.gamePack?.id === 1 && menu?.isTransferLatched?.() === true) return true;
  return menuRecipients(c).length === 0;
}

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
function notifyPreflightFailure(c, message) {
  const assets = stateOf(c)?.assets;
  if (assets && assets.lastPreflightFailure === message) return;
  if (assets) assets.lastPreflightFailure = message;
  notifyLane(c, message);
}

/** Reset the overview presentation to first-open Initialize state.
 * @param {any} c
 * @returns {void}
 */
function resetOverviewPresentation(c) {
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
function overviewPresentationOnKeyboardTabChange(c, oldTab) {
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
function ensureSecondaryLayer(c) {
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
function focusTitleSelection(c) {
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
function unmountSecondary(c) {
  const bucket = secondaryBucket(c);
  if (!bucket.secondaryMount) return;
  try {
    bucket.secondaryMount.unmount();
  } catch {
    /* expected: teardown is best-effort */
  }
  bucket.secondaryMount = null;
}

/**
 * @param {any} c
 * @param {any} layer
 * @returns {void}
 */
function clearSecondaryLayer(c, layer) {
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
function closeSecondary(c) {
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
function openSecondary(c, kind, { phase = 'ingame', returnTo = null, allowEmptyCharList = false } = {}) {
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
function secondarySignatureOf(sec) {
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

/**
 * @param {any} c
 * @param {any} layer
 * @param {any} sec
 * @returns {any}
 */
function mountSecondaryChar(c, layer, sec) {
  const doc = docOf(c);
  if (!doc) return null;
  const packId = packIdOf(c);
  const pack1 = packId === 1;
  if (sec.detail) {
    return mountCharacterDetail(doc, layer, sec.detail, {
      nativePointerPress: pack1,
      pointForEvent: pack1 ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
      onNativePointerPress: pack1 ? () => unlockAudioLane(c) : null,
      onTouch: pack1 ? /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y) : undefined,
      // S08-02: pack 1 accessible names use the drawn Korean text; packs 2-6 keep the English labels.
      packId,
      onClose: () => closeSecondaryDetail(c),
    }, sec.owner);
  }
  return mountCharacterList(doc, layer, sec.leaf, {
    nativePointerPress: pack1,
    pointForEvent: pack1 ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
    onNativePointerPress: pack1 ? () => unlockAudioLane(c) : null,
    // Approved ROP1-B215 (S05-T08) / ROP1-B221 (S05-V01): mounted rows
    // share the composite Pack-1 geometry with the canvas router.
    packId: patchOn(c, 'ROP1-B215') ? packId : null,
    onTouch: /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y),
    onCancel: () => (pack1 ? secondaryTouchAt(c, 230, 390) : secondaryCancel(c)),
  }, sec.owner);
}

/**
 * @param {any} c
 * @param {any} layer
 * @param {any} sec
 * @returns {any}
 */
function mountSecondaryKeyword(c, layer, sec) {
  const doc = docOf(c);
  if (!doc) return null;
  const packId = packIdOf(c);
  const pack1 = packId === 1;
  if (sec.detail) {
    return mountKeywordDetail(doc, layer, sec.detail, {
      nativePointerPress: pack1,
      pointForEvent: pack1 ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
      onNativePointerPress: pack1 ? () => unlockAudioLane(c) : null,
      onTouch: pack1 ? /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y) : undefined,
      // S08-02: pack 1 accessible names use the drawn Korean text; packs 2-6 keep the English labels.
      packId,
      onClose: () => closeSecondaryDetail(c),
    }, sec.owner);
  }
  return mountKeywordMenu(doc, layer, sec.leaf, {
    nativePointerPress: pack1,
    pointForEvent: pack1 ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
    onNativePointerPress: pack1 ? () => unlockAudioLane(c) : null,
    packId,
    keywordStates: pack1 ? keywordPlanContext(c).keywordStates : null,
    onTouch: /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y),
    onCancel: () => (pack1 ? secondaryTouchAt(c, 230, 390) : secondaryCancel(c)),
  }, sec.owner);
}

/**
 * @param {any} c
 * @param {any} layer
 * @param {any} sec
 * @returns {any}
 */
function mountSecondaryOptions(c, layer, sec) {
  const doc = docOf(c);
  if (!doc) return null;
  const packId = packIdOf(c);
  const pack1 = packId === 1;
  return mountOptionsMenu(doc, layer, sec.leaf, {
    nativePointerPress: pack1,
    // Approved ROP1-B220 (S05-T13): Pack 1 mounts the 18-row underline union.
    packId: patchOn(c, 'ROP1-B220') ? packId : null,
    pointForEvent: pack1 ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
    onNativePointerPress: pack1 ? () => unlockAudioLane(c) : null,
    onTouch: /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y),
    // S24-V01: the mounted 'options back and commit' control (label and
    // action options-back) is a pointer on the native cancel-icon zone, so
    // Pack 1 routes it through the canvas touch: the APK sends key -16
    // (0x4dc94 -> 0x5b31c) and commits the edited values.
    onBack: () => (pack1
      ? secondaryTouchAt(c, (sec.leaf.lcdW ?? 240) - 10, (sec.leaf.lcdH ?? 400) - 10)
      : secondaryOptionsCommit(c, 'touch-commit')),
  }, sec.owner);
}

/**
 * @param {any} c
 * @param {any} layer
 * @param {any} sec
 * @returns {any}
 */
function mountSecondaryQuit(c, layer, sec) {
  const doc = docOf(c);
  if (!doc) return null;
  const pack1 = packIdOf(c) === 1;
  return mountQuitMenu(doc, layer, sec.leaf, {
    nativePointerPress: pack1,
    pointForEvent: pack1 ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
    onNativePointerPress: pack1 ? () => unlockAudioLane(c) : null,
    // S08-02: pack 1 accessible names use the drawn Korean text; packs 2-6 keep the English labels.
    packId: packIdOf(c),
    onTouch: /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y),
    onCancel: () => secondaryQuitAction(c, 0),
  }, sec.owner, /** @type {any} */ (quitRowLabels(c)));
}

/**
 * @param {any} c
 * @param {any} layer
 * @param {any} sec
 * @returns {any}
 */
function mountSecondaryHelp(c, layer, sec) {
  const doc = docOf(c);
  if (!doc) return null;
  const packId = packIdOf(c);
  const pack1 = packId === 1;
  return mountHelpMenu(doc, layer, sec.leaf, {
    nativePointerPress: pack1,
    // Approved ROP1-B210 (S05-T03): Pack 1 mounts the grown lower half.
    packId: patchOn(c, 'ROP1-B210') ? packId : null,
    pointForEvent: pack1 ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
    onNativePointerPress: pack1 ? () => unlockAudioLane(c) : null,
    onTouch: pack1 ? /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y) : undefined,
    onTopicLeft: () => secondaryHelpTopic(c, -1),
    onTopicRight: () => secondaryHelpTopic(c, 1),
    onPrevPage: () => secondaryHelpPage(c, -1),
    onNextPage: () => secondaryHelpPage(c, 1),
    onClose: () => secondaryCancel(c),
  }, sec.owner);
}

/**
 * @param {any} c
 * @param {any} layer
 * @param {any} sec
 * @returns {any}
 */
function mountSecondaryFor(c, layer, sec) {
  if (sec.kind === 'char') return mountSecondaryChar(c, layer, sec);
  if (sec.kind === 'keyword') return mountSecondaryKeyword(c, layer, sec);
  if (sec.kind === 'options') return mountSecondaryOptions(c, layer, sec);
  if (sec.kind === 'quit') return mountSecondaryQuit(c, layer, sec);
  if (sec.kind === 'help') return mountSecondaryHelp(c, layer, sec);
  return null;
}

/** Mount (or refresh) the live secondary layer; hides while empty.
 * @param {any} c
 * @returns {void}
 */
function syncSecondaryLayer(c) {
  const bucket = secondaryBucket(c);
  const layer = ensureSecondaryLayer(c);
  if (!layer) return;
  if (!bucket.secondary) {
    if (!layer.hidden) clearSecondaryLayer(c, layer);
    return;
  }
  layer.hidden = false;
  const sig = secondarySignatureOf(bucket.secondary);
  if (sig === bucket.secondaryMountSig && bucket.secondaryMount) return; // mounts are stable per state
  unmountSecondary(c);
  try {
    bucket.secondaryMount = mountSecondaryFor(c, layer, bucket.secondary);
    bucket.secondaryMountSig = sig;
  } catch (error) {
    notifyLane(c, `보조 메뉴를 표시할 수 없습니다: ${(/** @type {any} */ (error)).message}`);
  }
}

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
function secondaryKey(c, action) {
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
function secondaryTabIconTo(c, t) {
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
  handleMenuEffect(c, menu.touchTab(t));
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
function transferRowZone(c) {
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
function leafTabAt(c, x, y) {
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
function secondaryTouchAt(c, x, y) {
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
function secondaryHelpTopic(c, delta) {
  const sec = secondaryBucket(c).secondary;
  if (!sec || sec.kind !== 'help') return;
  secondaryKey(c, delta < 0 ? 'left' : 'right');
}

/** Help page steps from the positioned mount callbacks.
 * @param {any} c
 * @param {number} delta
 * @returns {void}
 */
function secondaryHelpPage(c, delta) {
  const sec = secondaryBucket(c).secondary;
  if (!sec || sec.kind !== 'help') return;
  secondaryKey(c, delta < 0 ? 'up' : 'down');
}

// ---------------------------------------------------------------------------
// Secondary effects, details and return routing
// ---------------------------------------------------------------------------

/**
 * Execute one secondary effect object (host-owned side of intents).
 * @param {any} c
 * @param {any} effect
 * @param {any} [keywordSource]
 * @param {boolean} [titleMusicServiced]
 * @param {any} [stagedOptionsCommit]
 * @returns {void}
 */
function runSecondaryEffect(c, effect, keywordSource = null, titleMusicServiced = false, stagedOptionsCommit = null) {
  if (!effect) return;
  const sec = secondaryBucket(c).secondary;
  if (!sec) return;
  if (effect.type === 'open-character-detail') {
    openCharacterDetail(c, effect.row, effect.listIndex);
    return;
  }
  if (effect.type === 'open-keyword-detail') {
    openKeywordDetail(c, effect.id, effect.listIndex, keywordSource);
    return;
  }
  if (effect.type === 'close-character-detail' || effect.type === 'close-keyword-detail') {
    closeSecondaryDetail(c);
    return;
  }
  if (effect.type === 'keyword-category') {
    rebuildKeywordCategory(c, effect.category);
    return;
  }
  if (effect.type === 'options-navigate' || effect.type === 'options-apply') {
    runOptionsEffect(c, sec, effect);
    return;
  }
  if (effect.type === 'options-commit') {
    secondaryOptionsCommit(c, effect.reason, titleMusicServiced, stagedOptionsCommit ?? sec.optionsCommitResult);
    return;
  }
  if (effect.type === 'quit-action') {
    secondaryQuitAction(c, effect.index);
    return;
  }
  if (effect.type === 'quit-save-ack') {
    handleMenuEffect(c, nativeMenuOf(c)?.confirm());
    return;
  }
  if (effect.type === 'close') secondaryCloseReason(c, effect.reason, titleMusicServiced);
}

/**
 * @param {any} c
 * @param {any} sec
 * @param {any} effect
 * @returns {void}
 */
function runOptionsEffect(c, sec, effect) {
  const fn = c?.api?.runOptionIntents;
  if (typeof fn !== 'function') return;
  const saveResult = fn(sec.leaf, effect.intents);
  if (saveResult?.ok === false && packIdOf(c) === 1) {
    sec.optionsSaveFailed = true;
    firePatch(c, 'ROP1-B10', 'runSecondaryEffect.optionsSaveFailed', { type: effect.type });
  }
}

/** Open a character detail over the frozen list (state2 kept as-is).
 * @param {any} c
 * @param {any} row
 * @param {any} listIndex
 * @returns {void}
 */
function openCharacterDetail(c, row, listIndex) {
  const bucket = secondaryBucket(c);
  const sec = bucket.secondary;
  if (!sec || sec.kind !== 'char' || !catalogsOf(c)) return;
  const { owner, leaf } = sec;
  let detail;
  try {
    detail = restampState(createCharacterDetail({
      row,
      listIndex: listIndex ?? 0,
      page: leaf.page ?? 0,
      catalogs: catalogsOf(c),
      portraitCount: portraitChildCount(c),
    }), owner);
  } catch (error) {
    notifyLane(c, `캐릭터 정보를 열 수 없습니다: ${(/** @type {any} */ (error)).message}`);
    return;
  }
  advanceOwner(owner);
  sec.detail = restampState(detail, owner);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, requestOf(c));
}

/**
 * @param {any} source
 * @param {number} listIndex
 * @param {number} id
 * @returns {boolean}
 */
function validKeywordListIndex(source, listIndex, id) {
  if (!Number.isInteger(listIndex) || listIndex < 0) return false;
  if (!Array.isArray(source?.enabledIds)) return false;
  return listIndex < source.enabledIds.length && source.enabledIds[listIndex] === id;
}

/** Open a keyword detail; unread (2) marks read (3) synchronously.
 * @param {any} c
 * @param {any} id
 * @param {any} listIndex
 * @param {any} [keywordSource]
 * @returns {void}
 */
function openKeywordDetail(c, id, listIndex, keywordSource = null) {
  const sec = secondaryBucket(c).secondary;
  if (!sec || sec.kind !== 'keyword' || !catalogsOf(c)) return;
  const { owner, leaf } = sec;
  const source = keywordSource ?? leaf;
  // Approved ROP1-B98 (S12-V01, round 8): the APK KeywordDscMenu_OnMsgOpen read _enAbledKeywordIdx[sel & 0xff] unchecked; the port requires an in-range enabledIds slot.
  if (patchOn(c, 'ROP1-B98') && packIdOf(c) === 1 && !validKeywordListIndex(source, listIndex, id)) {
    firePatch(c, 'ROP1-B98', 'openKeywordDetail.guard', { id, listIndex });
    return;
  }
  const entryState = keywordEntryState(c, id, source);
  if (entryState === null) return;
  if (entryState === 2 && sec.phase === 'ingame' && sessionOf(c)) {
    try {
      markKeywordRead(sessionOf(c), catalogsOf(c), id);
      stateOf(c).session.lastSnap = sessionOf(c).snapshot();
    } catch (error) {
      notifyLane(c, `키워드 읽음 처리 실패: ${(/** @type {any} */ (error)).message}`);
      return;
    }
  }
  let detail;
  try {
    detail = restampState(createKeywordDetail(/** @type {any} */ ({
      id,
      keywordState: entryState,
      packId: packIdOf(c),
      catalogs: catalogsOf(c),
      category: leaf.category ?? 0,
      listIndex: listIndex ?? 0,
    })), owner);
  } catch (error) {
    notifyLane(c, `키워드를 열 수 없습니다: ${(/** @type {any} */ (error)).message}`);
    return;
  }
  advanceOwner(owner);
  sec.detail = restampState(detail, owner);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, requestOf(c));
}

/** Entry state for a frozen keyword id (1..3, null when unknown).
 * @param {any} c
 * @param {any} id
 * @param {any} [leaf]
 * @returns {any}
 */
function keywordEntryState(c, id, leaf = secondaryBucket(c).secondary?.leaf) {
  if (!Array.isArray(leaf?.enabledIds)) return null;
  if (!leaf.enabledIds.includes(id)) return null;
  try {
    const session = sessionOf(c);
    const snap = session && !stateOf(c)?.session?.halt ? session.snapshot() : lastSnapOf(c);
    const states = decodePacked2(snap?.switches?.keywords, 80);
    const state = states[id];
    return state === 1 || state === 2 || state === 3 ? state : null;
  } catch {
    return null;
  }
}

/** Close the open detail back to the same frozen list/selection.
 * @param {any} c
 * @returns {void}
 */
function closeSecondaryDetail(c) {
  const sec = secondaryBucket(c).secondary;
  if (!sec || !sec.detail) return;
  const { owner, leaf } = sec;
  // Reinstalling either list calls ElementPointXY and clears its retained point.
  if (packIdOf(c) === 1 && (sec.kind === 'char' || sec.kind === 'keyword')) sec.renderPoint = null;
  advanceOwner(owner);
  sec.detail = null;
  sec.leaf = restampState(leaf, owner);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  const token = requestOf(c);
  if (sec.phase === 'ingame') requestMenuPaintLane(c, token);
  else requestTitlePaintLane(c, token);
}

/**
 * Rebuild the frozen keyword list at a native category transition.
 * @param {any} c
 * @param {number} category
 * @returns {void}
 */
function rebuildKeywordCategory(c, category) {
  const sec = secondaryBucket(c).secondary;
  if (!sec || sec.kind !== 'keyword' || !catalogsOf(c)) return;
  if (!Number.isInteger(category) || category < 0 || category > 2) return;
  const session = sessionOf(c);
  const snap = session && !stateOf(c)?.session?.halt ? session.snapshot() : lastSnapOf(c);
  const keywordStates = decodePacked2(snap?.switches?.keywords, 80);
  const { owner, leaf } = sec;
  const enabledIds = buildKeywordEnabledIds(keywordStates, category, catalogsOf(c));
  const next = Object.freeze({
    ...leaf,
    category,
    focus: 'category',
    enabledIds: Object.freeze([...enabledIds]),
    enabledSlots: Object.freeze(Array.from({ length: 81 }, (_, i) => enabledIds[i] ?? leaf.enabledSlots?.[i] ?? 0)),
    selectedIndex: 0,
    page: 0,
    pageCount: Math.max(1, Math.ceil(enabledIds.length / 25)),
    count: enabledIds.length,
  });
  advanceOwner(owner);
  sec.leaf = restampState(next, owner);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  const token = requestOf(c);
  if (sec.phase === 'ingame') requestMenuPaintLane(c, token);
  else requestTitlePaintLane(c, token);
}

/**
 * Resolve the option vector this commit persists (B104-aware).
 * @param {any} c
 * @param {any} sec
 * @param {string} reason
 * @returns {Array<number>}
 */
function optionsCommitValues(c, sec, reason) {
  const { leaf } = sec;
  // Approved ROP1-B104 (S15-01, round 9): the APK saves _iOptBefSel on open (0x5a7bc) without reading it so CLR (-16) commits _iOptionSel (0x5b31c); the port restores leaf.before, re-applies live settings and saves on the cancel key.
  const restoreBefore = patchOn(c, 'ROP1-B104') && reason === 'cancel-commit' && Array.isArray(leaf.before);
  if (restoreBefore) firePatch(c, 'ROP1-B104', 'secondaryOptionsCommit.cancelRestore', { phase: sec.phase });
  return restoreBefore ? [...leaf.before] : [...leaf.values];
}

/**
 * Repaint a live Pack 2-6 options failure in place.
 * @param {any} c
 * @param {string} phase
 * @returns {void}
 */
function repaintOptionsFailure(c, phase) {
  // Failure: the owner, its pending values, and retry controls stay
  // live (commitOptionsTransaction already restored live settings and
  // notified truthfully). Repaint in place; do not navigate away.
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  if (phase === 'ingame' && screenOf(c) === 'game' && nativeMenuOf(c)?.isOpen()) requestMenuPaintLane(c, requestOf(c));
  else if (phase === 'nogame' && screenOf(c) === 'title') requestTitlePaintLane(c, requestOf(c));
}

/**
 * Post-close audio/repaint/notice tail of an options commit.
 * @param {any} c
 * @param {any} sec
 * @param {boolean} pack1
 * @param {boolean} titleMusicServiced
 * @param {boolean} saveFailed
 * @returns {void}
 */
function finishOptionsCommit(c, sec, pack1, titleMusicServiced, saveFailed) {
  const { phase } = sec;
  // [audit-J2] options-close-restores-bgm: native OptionMenu_KeyPressed in-game exit (0x5b33c)
  // branches to GMenuFrame_SetElementFunc without reloading BGM; only title exit (0x5b348)
  // reloads clip 8. A live clip kept by Approved ROP1-B96 (S16-03) simply keeps playing;
  // a clip stopped inside the leaf stays silent until the next room change.
  const unlockAudio = c?.api?.unlockAudio;
  if (typeof unlockAudio === 'function') {
    unlockAudio.nativeGuestInput = Boolean(pack1 && phase === 'nogame' && !titleMusicServiced);
    try {
      if (phase === 'nogame' && optionsBucket(c).bgmEnabled === true && !stateOf(c).audio?.muted && !titleMusicServiced) unlockAudio();
    } finally {
      unlockAudio.nativeGuestInput = false;
    }
  }
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  if (screenOf(c) === 'game' && nativeMenuOf(c)?.isOpen()) requestMenuPaintLane(c, requestOf(c));
  else if (screenOf(c) === 'title') requestTitlePaintLane(c, requestOf(c));
  // S15-V01: report the B10 kept-RAM failure once in the game frame after the menu closes (dismiss-only, no retry or reload).
  if (!pack1 || !saveFailed) return;
  notifyLane(c, '설정을 저장하지 못했습니다');
  c?.api?.showFrameError?.('설정을 저장하지 못했습니다.', { retryAction: 'dismiss', showContinue: true });
  firePatch(c, 'ROP1-B10', 'secondaryOptionsCommit.saveFailed', { phase });
}

/**
 * Options commit/cancel (OK and the cancel-icon touch persist
 * `leaf.values`; the Pack 1 cancel KEYS restore `leaf.before` and save
 * via Approved ROP1-B104). Pack 1 leaves even on write failure and uses
 * the save-failure notice presentation after returning.
 * @param {any} c
 * @param {string} [reason]
 * @param {boolean} [titleMusicServiced]
 * @param {any} [stagedCommitResult]
 * @returns {void}
 */
function secondaryOptionsCommit(c, reason, titleMusicServiced = false, stagedCommitResult = null) {
  const sec = secondaryBucket(c).secondary;
  if (!sec || sec.kind !== 'options') return;
  const { leaf, phase } = sec;
  const pack1 = packIdOf(c) === 1;
  const nextValues = optionsCommitValues(c, sec, /** @type {any} */ (reason));
  const staged = stagedCommitResult ?? sec.optionsCommitResult;
  delete sec.optionsCommitResult;
  const commit = c?.api?.commitOptionsTransaction;
  const result = staged ?? (typeof commit === 'function'
    ? commit(nextValues, [...leaf.endings])
    : { ok: false });
  const saveFailed = !result.ok || sec.optionsSaveFailed === true;
  if (!result.ok && !pack1) {
    repaintOptionsFailure(c, phase);
    return;
  }
  const ret = sec.returnTo;
  closeSecondary(c);
  if (ret.type === 'quit') openSecondary(c, 'quit', { phase: 'ingame', returnTo: { type: 'overview' } });
  // overview/title-main need no reopen: the owner is simply gone.
  finishOptionsCommit(c, sec, pack1, titleMusicServiced, saveFailed);
}

/**
 * @param {any} c
 * @param {any} sec
 * @returns {void}
 */
function quitReturnAction(c, sec) {
  void sec;
  // 게임복귀: ordinary close, same session + timer resume.
  closeSecondary(c);
  c?.api?.closeNativeMenu?.();
}

/**
 * @param {any} c
 * @returns {void}
 */
function quitSaveAction(c) {
  // Deferred real commit/process sequence (async): failures surface
  // through the notice path, never as unhandled rejections.
  const save = c?.api?.quitMenuSave;
  if (typeof save === 'function') Promise.resolve(save()).catch(error => c?.api?.reportError?.(error, requestOf(c)));
}

/**
 * @param {any} c
 * @param {any} sec
 * @returns {void}
 */
function quitHelpAction(c, sec) {
  // Help uses a separate menu; the quit selection survives its return.
  openSecondary(c, 'help', {
    phase: 'ingame',
    returnTo: { type: 'quit', sel: packIdOf(c) === 1 ? sec.leaf.selectedIndex : 0 },
  });
}

/**
 * @param {any} c
 * @param {any} sec
 * @returns {void}
 */
function quitExitAction(c, sec) {
  // 게임종료: leave for the title without an implicit save. Native
  // QuitMenu_Select row3 enters loader5 -> MenuFrame_SetElementFunc:
  // the original five-row main menu, never the splash prompt.
  const session = sessionOf(c);
  if (session?.gamePack?.id === 1) {
    // LoadFrame_SetElementFunc installs NullKey immediately but leaves the
    // resources and last framebuffer intact until its following Process.
    stateOf(c).title.pendingNativeTitleReturn = {
      session,
      request: requestOf(c),
      mapId: session.snapshot().mapId,
      secondary: sec,
      menuEpoch: nativeMenuOf(c).snapshot().epoch,
      anchor: timersBucket(c).lastMenuTick || timersBucket(c).lastTick,
    };
    // Cancel an older async room paint without changing its last pixels.
    c?.renderer?.invalidate?.();
    return;
  }
  closeSecondary(c);
  c?.api?.closeNativeMenuSilent?.();
  c?.api?.backToTitle?.({ mainMenu: true });
}

/**
 * QuitMenu row actions (host-executed, never implicit saves).
 * @param {any} c
 * @param {number} index
 * @returns {void}
 */
function secondaryQuitAction(c, index) {
  if (nativeTitleReturnOwnsInputLane(c)) return;
  const sec = secondaryBucket(c).secondary;
  if (!sec || sec.kind !== 'quit') return;
  if (index === 0) {
    quitReturnAction(c, sec);
    return;
  }
  if (index === 1) {
    quitSaveAction(c);
    return;
  }
  if (index === 2) {
    quitHelpAction(c, sec);
    return;
  }
  quitExitAction(c, sec);
}

/** Generic secondary cancel (char/keyword/help close reasons).
 * @param {any} c
 * @returns {void}
 */
function secondaryCancel(c) {
  const sec = secondaryBucket(c).secondary;
  if (!sec) return;
  if (sec.detail) {
    closeSecondaryDetail(c);
    return;
  }
  const { kind } = sec;
  if (kind === 'options') {
    // Approved ROP1-B104 (S15-01, round 9): the APK commits _iOptionSel on the cancel key (0x5b31c); the port restores leaf.before and saves. The cancel-icon touch commits the edited values instead (S24-V01).
    secondaryOptionsCommit(c, patchOn(c, 'ROP1-B104') && packIdOf(c) === 1 ? 'cancel-commit' : undefined);
    return;
  }
  if (kind === 'quit') {
    // QuitMenu cancel (key -16 / Escape / cancel zone / cancel button)
    // returns to the notebook overview with the timer still paused
    // (QuitMenu_KeyPressed 0x5bc00 -> GMenuFrame_isBackGameMenuTab 0x3afbc
    // -> GMenuFrame_SetElementFunc 0x3af28); only row 0 confirm
    // (QuitMenu_Select(0) 0x5b9c8 -> GMenuFrame_Finalize 0x3b140) takes
    // the game-return path via secondaryQuitAction(0).
    secondaryCloseReason(c, 'notebook-overview');
    return;
  }
  secondaryCloseReason(c, sec.kind === 'help' && sec.phase === 'nogame' ? 'title-main' : 'notebook-overview');
}

/**
 * Reopen QuitMenu at the retained selection (help-from-quit return).
 * @param {any} c
 * @param {any} sec
 * @param {any} decision
 * @returns {void}
 */
function reopenQuitReturn(c, sec, decision) {
  const phase = sec.phase;
  closeSecondary(c);
  if (phase !== 'ingame') {
    requestTitlePaintLane(c, requestOf(c));
    return;
  }
  if (!openSecondary(c, 'quit', { phase: 'ingame', returnTo: { type: 'overview' } })) return;
  const reopened = secondaryBucket(c).secondary;
  if (!reopened || reopened.kind !== 'quit') return;
  advanceOwner(reopened.owner);
  reopened.leaf = restampState({ ...reopened.leaf, selectedIndex: decision.sel }, reopened.owner);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, requestOf(c));
}

/**
 * Return to the retained title main selection.
 * @param {any} c
 * @param {boolean} titleMusicServiced
 * @returns {void}
 */
function closeTitleReturn(c, titleMusicServiced) {
  // Approved ROP1-B94 (S16-01): the APK reloads BG08 from 0:00 on every MenuFrame return; the port keeps a live clip 8.
  const wasTitle = screenOf(c) === 'title';
  const patched = patchOn(c, 'ROP1-B94');
  closeSecondary(c);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  const title = stateOf(c).title;
  if (title.titleMenu && !titleMusicServiced && (patched ? wasTitle : true)) {
    c?.api?.syncTitleDestinationMusic?.('secondary', title.titleMenu.state.view, patched ? {} : { restart: true });
  }
  if (patched) firePatch(c, 'ROP1-B94', 'secondaryCloseReason.keepClip', { wasTitle });
  requestTitlePaintLane(c, requestOf(c));
}

/**
 * Hand the leaving leaf selection to the overview preview.
 * @param {any} c
 * @param {any} sec
 * @returns {void}
 */
function handoffOverviewPreview(c, sec) {
  // Approved ROP1-B312 (S12-03): the APK retains the leaving keyword category / character selection for the overview preview while OK reopens the list at the first category / page 1; the port resets the preview to the first category / page 1 on pack-1 leaf return.
  if (!sec || (sec.kind !== 'char' && sec.kind !== 'keyword')) return;
  try {
    const bucket = secondaryBucket(c);
    if (packIdOf(c) === 1 && patchOn(c, 'ROP1-B312')) {
      bucket.overviewPresentation = overviewKeyboardTabChange(bucket.overviewPresentation, sec.kind === 'char' ? 1 : 2);
      if (sec.kind === 'keyword') nativeMenuOf(c).keywordCategory = 0;
      firePatch(c, 'ROP1-B312', 'secondaryCloseReason.resetPreview', { kind: sec.kind });
    } else if (packIdOf(c) !== 1) {
      bucket.overviewPresentation = sec.kind === 'char'
        ? captureCharLeafForOverview(bucket.overviewPresentation, sec.leaf)
        : captureKeywordLeafForOverview(bucket.overviewPresentation, sec.leaf);
    }
  } catch {
    /* expected: handoff is best-effort; preview falls back to defaults */
  }
}

/**
 * Route a component close reason to its return owner.
 * @param {any} c
 * @param {string} reason
 * @param {boolean} [titleMusicServiced]
 * @returns {void}
 */
function secondaryCloseReason(c, reason, titleMusicServiced = false) {
  const sec = secondaryBucket(c).secondary;
  if (!sec) return;
  const decision = resolveSecondaryReturn(sec.returnTo, reason);
  if (decision.action === 'reopen-quit') {
    reopenQuitReturn(c, sec, decision);
    return;
  }
  if (decision.action === 'close-title') {
    closeTitleReturn(c, titleMusicServiced);
    return;
  }
  handoffOverviewPreview(c, sec);
  closeSecondary(c);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  if (nativeMenuOf(c)?.isOpen()) requestMenuPaintLane(c, requestOf(c));
}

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
function secondaryRenderPoint(c) {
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
function commitSecondaryRenderPoint(c, receipt, titleMusicServiced = false) {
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
function buildSecondaryPlan(c, point = secondaryRenderPoint(c)) {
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

/**
 * Resolve original art groups for secondary plans (sparse is fatal).
 * @param {any} c
 * @param {any} plan
 * @returns {Promise<any>}
 */
async function resolveSecondaryArt(c, plan) {
  /**
   * @param {string} name
   * @returns {Promise<Array<any>>}
   */
  const loadGroup = async (name) => {
    let items = null;
    try {
      items = childItemsOf(c, name);
    } catch {
      throw new Error(`native secondary art unavailable: ${name}`);
    }
    const out = await loadMenuImagesBounded(items ?? [], item => c.renderer.loadImage(item.url, item.format));
    return out ?? [];
  };
  // S07-01: MenuFrame_select 0x51f54 row 1 (0x51f98 bl OptionMenu_init 0x5b4ac,
  // 0x51fa4 b OptionMenu_OnMsgOpen 0x5a908) and row 2 (0x51fac b
  // HelpMenu_OnMsgOpen 0x49b6c) call no loader; loadCommon 0x5bf24 never
  // loads p/RMPF; CharInfoMenu_init 0x2f4ec (0x2f520 bl CharInfo_getImgIdx
  // 0x4a5c4, 0x2f534 add r1,#"p/RMPF" 0x6e360, 0x2f540 b MI_LoadImage
  // 0x522ec) is the sole reader of p/RMPF. A leaf waits only for the
  // banks its own plan draws. Packs 2-6 keep resolving all five groups
  // unchanged; Pack 1 resolves only banks referenced by plan.ops.
  const isPack1 = packIdOf(c) === 1;
  if (!isPack1 || !plan || !Array.isArray(plan.ops)) {
    const [rmgc, rmgm, rmkw, rmpf, rpt1] = await Promise.all([
      loadGroup('p/RMGC'), loadGroup('p/RMGM'), loadGroup('p/RMKW'), loadGroup('p/RMPF'), loadGroup('c/RPT1'),
    ]);
    return { 'p/RMGC': rmgc, 'p/RMGM': rmgm, 'p/RMKW': rmkw, 'p/RMPF': rmpf, 'c/RPT1': rpt1, rpt1 };
  }
  const needed = new Set();
  for (const op of plan.ops) {
    if (!op || typeof op !== 'object') continue;
    if (op.op === 'image' && op.art) needed.add(op.art);
    else if (op.op === 'body-lines') needed.add('c/RPT1');
    else if (op.op === 'text' && op.width != null) needed.add('c/RPT1');
  }
  const loadIfNeeded = /** @param {any} name @returns {any} */ (name) => (needed.has(name) ? loadGroup(name) : Promise.resolve([]));
  const [rmgc, rmgm, rmkw, rmpf, rpt1] = await Promise.all([
    loadIfNeeded('p/RMGC'), loadIfNeeded('p/RMGM'), loadIfNeeded('p/RMKW'), loadIfNeeded('p/RMPF'), loadIfNeeded('c/RPT1'),
  ]);
  return { 'p/RMGC': rmgc, 'p/RMGM': rmgm, 'p/RMKW': rmkw, 'p/RMPF': rmpf, 'c/RPT1': rpt1, rpt1 };
}

/**
 * @param {any} groups
 * @param {any} op
 * @returns {void}
 */
function assertBodyLinesArt(groups, op) {
  for (const line of op.lines ?? []) {
    for (const item of line.items ?? []) {
      if (item.kind === 'icon' && (groups.rpt1?.[item.iconIndex] === null || groups.rpt1?.[item.iconIndex] === undefined)) {
        throw new Error(`native secondary art unavailable: c/RPT1[${String(item.iconIndex)}]`);
      }
    }
  }
}

/**
 * Required-art preflight over a fresh secondary plan (no canvas).
 * @param {any} c
 * @param {any} plan
 * @param {any} groups
 * @returns {void}
 */
function assertSecondaryArtReady(c, plan, groups) {
  const needFont = plan.ops.some(/** @param {any} op @returns {any} */ (op) => op.op === 'text' || op.op === 'lr-select' || op.op === 'body-lines');
  if (needFont && (!c.renderer?.font || typeof c.renderer.font.drawGlyph !== 'function')) {
    throw new Error('native secondary art unavailable: recovered bitmap font');
  }
  for (const op of plan.ops) {
    if (op.op === 'image') {
      const group = groups[op.art];
      if (!Array.isArray(group) || group[op.child] === null || group[op.child] === undefined) {
        throw new Error(`native secondary art unavailable: ${op.art}[${op.child}]`);
      }
    } else if (op.op === 'missing-portrait') {
      throw new Error(`native secondary art unavailable: ${op.art ?? 'p/RMPF'}[${op.child ?? '?'}]`);
    } else if (op.op === 'body-lines') {
      assertBodyLinesArt(groups, op);
    }
  }
}

/**
 * Canvas adapter from secondary plans to the single renderer.
 * @param {any} c
 * @param {any} groups
 * @param {{ nativeInclusiveLines?: boolean, nativePens565?: boolean, nativeAlphaRects?: boolean }} [options]
 * @returns {any}
 */
function secondaryCanvasAdapter(c, groups, { nativeInclusiveLines = false, nativePens565 = false, nativeAlphaRects = false } = {}) {
  const ctx = c.renderer.ctx;
  /**
   * @param {any} colorIn
   * @returns {string}
   */
  const css = (colorIn) => {
    let color = colorIn;
    if (nativePens565) {
      // HF_SetColor packs Help pens into RGB565 before drawing. Both the
      // heading's RGB object and the body's inline hex colors use that pen.
      if (typeof color === 'string') {
        const hex = /^#([0-9a-f]{6})$/i.exec(color);
        if (hex) {
          const value = Number.parseInt(hex[1], 16);
          color = { r: value >>> 16, g: (value >>> 8) & 255, b: value & 255 };
        }
      }
      if (color && [color.r, color.g, color.b].every(Number.isFinite)) {
        return `rgb(${Math.round((color.r >> 3) * 255 / 31)},${Math.round((color.g >> 2) * 255 / 63)},${Math.round((color.b >> 3) * 255 / 31)})`;
      }
    }
    if (typeof color === 'string') return color;
    if (color && Number.isFinite(color.r)) return `rgb(${color.r},${color.g},${color.b})`;
    return '#000';
  };
  return {
    /**
     * @param {string} art
     * @param {number} child
     * @param {number} x
     * @param {number} y
     * @param {any} anchor
     * @returns {boolean}
     */
    image(art, child, x, y, anchor) {
      const group = groups ? groups[art] : undefined;
      const img = Array.isArray(group) ? group[child] : undefined;
      if (!img) return false;
      c.renderer.drawAnchored(img, x, y, anchor, 1);
      return true;
    },
    /**
     * @param {any} op
     * @returns {never}
     */
    missingPortrait(op) {
      throw new Error(`native secondary art unavailable: ${op?.art ?? 'p/RMPF'}[${op?.child ?? '?'}]`);
    },
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {any} color
     * @param {number} [alpha]
     * @returns {void}
     */
    fill(x, y, w, h, color, alpha) {
      if (nativeAlphaRects && typeof alpha === 'number' && alpha < 1
        && color?.r === 0 && color?.g === 0 && color?.b === 0) {
        // GMenuFrame_drawDscBoxFrame darkens truncated RGB565 with /256.
        paintNativeAlphaRect(ctx, { x, y, w, h }, Math.round(alpha * 255));
        return;
      }
      ctx.globalAlpha = alpha ?? 1;
      ctx.fillStyle = css(color);
      ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = 1;
    },
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {any} color
     * @returns {void}
     */
    border(x, y, w, h, color) {
      ctx.strokeStyle = css(color);
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    },
    /**
     * @param {string} text
     * @param {number} x
     * @param {number} y
     * @param {any} color
     * @param {any} align
     * @param {number} [width]
     * @returns {void}
     */
    text(text, x, y, color, align, width) {
      const ink = css(color);
      if (width === undefined || width === null) {
        c.renderer.drawRunText(String(text), x, y, ink, align || 'left');
        return;
      }
      if (!c.renderer.font || typeof c.renderer.font.drawGlyph !== 'function') {
        throw new Error('native secondary render: recovered bitmap font required');
      }
      const icons = Array.isArray(groups?.rpt1) ? groups.rpt1 : [];
      const laid = layoutText(String(text), {
        font: c.renderer.font,
        width,
        maxLines: 32,
        align: align || 'left',
        defaultColor: packIdOf(c) === 1 ? ink : undefined,
        // HF_DrawTextAnchorH3 0x484b8..0x484e8 advances by Gbm_getWidth.
        iconDrawWidths: packIdOf(c) === 1 ? icons.map(/** @param {any} art @returns {any} */ (art) => art.width) : undefined,
      });
      if (laid.pages.length !== 1) throw new Error('native secondary render: text overflows its frame');
      drawLaidOutPage(ctx, c.renderer.font, laid.pages[0], x, y, {
        /**
         * @param {any} iconCtx
         * @param {number} index
         * @param {number} ix
         * @param {number} iy
         * @returns {void}
         */
        drawIcon(iconCtx, index, ix, iy) {
          const art = icons[index];
          if (art) iconCtx.drawImage(art, Math.round(ix), Math.round(iy));
        },
      });
    },
    /**
     * @param {any} segments
     * @param {any} color
     * @returns {void}
     */
    lines(segments, color) {
      // Segments arrive as native {x1,y1,x2,y2} pens (array forms also
      // accepted); anything else fails loudly instead of guessing.
      const list = segments ?? [];
      if (!Array.isArray(list)) throw new TypeError('native secondary render: line segments required');
      ctx.strokeStyle = css(color);
      ctx.lineWidth = 1;
      for (const seg of list) {
        const [x0, y0, x1, y1] = Array.isArray(seg) ? seg : [seg?.x1, seg?.y1, seg?.x2, seg?.y2];
        if (![x0, y0, x1, y1].every(Number.isFinite)) {
          throw new TypeError('native secondary render: line segment coordinates required');
        }
        if (nativeInclusiveLines && (x0 === x1 || y0 === y1)) {
          // Native menu arrows include both integer endpoints, even a point.
          ctx.fillStyle = css(color);
          ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) + 1, Math.abs(y1 - y0) + 1);
          continue;
        }
        ctx.beginPath();
        ctx.moveTo(x0 + 0.5, y0 + 0.5);
        ctx.lineTo(x1 + 0.5, y1 + 0.5);
        ctx.stroke();
      }
    },
    /**
     * @param {number} x1
     * @param {number} y1
     * @param {number} x2
     * @param {number} y2
     * @param {any} color
     * @returns {void}
     */
    line(x1, y1, x2, y2, color) {
      ctx.strokeStyle = css(color);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x1 + 0.5, y1 + 0.5);
      ctx.lineTo(x2 + 0.5, y2 + 0.5);
      ctx.stroke();
    },
    /**
     * @param {number} index
     * @param {number} x
     * @param {number} y
     * @returns {void}
     */
    drawIcon(index, x, y) {
      const icons = Array.isArray(groups?.rpt1) ? groups.rpt1 : [];
      const art = icons[index];
      if (!art) throw new Error(`native secondary art unavailable: c/RPT1[${String(index)}]`);
      ctx.drawImage(art, Math.round(x), Math.round(y));
    },
  };
}

/**
 * Omitted banks referenced by a fresh Pack-1 secondary plan.
 * @param {any} plan
 * @param {any} groups
 * @returns {Array<string>}
 */
function omittedSecondaryArt(plan, groups) {
  if (!Array.isArray(plan?.ops)) return [];
  const freshNeeded = new Set();
  for (const op of plan.ops) {
    if (!op || typeof op !== 'object') continue;
    if (op.op === 'image' && op.art) freshNeeded.add(op.art);
    else if (op.op === 'body-lines') freshNeeded.add('c/RPT1');
    else if (op.op === 'text' && op.width != null) freshNeeded.add('c/RPT1');
  }
  return [...freshNeeded].filter((name) => {
    const group = groups[name];
    return !Array.isArray(group) || group.length === 0;
  });
}

/**
 * Re-resolve banks for a fresh plan whose first groups omitted a draw.
 * @param {any} c
 * @param {any} live
 * @param {any} fresh
 * @returns {Promise<any>}
 */
async function recheckSecondaryArt(c, live, fresh) {
  const freshGroups = await resolveSecondaryArt(c, fresh);
  const recheck = secondaryBucket(c).secondary;
  if (!recheck || recheck.owner !== live || !live.isLive() || !isLiveFor(fresh, live)) {
    return { status: 'stale' };
  }
  const rePoint = secondaryRenderPoint(c);
  const reFresh = buildSecondaryPlan(c, rePoint);
  if (!reFresh || !isLiveFor(reFresh, live)) return { status: 'stale' };
  // Required-art preflight over the re-checked fresh plan.
  assertSecondaryArtReady(c, reFresh, freshGroups);
  stateOf(c).assets.lastPreflightFailure = null;
  return { status: 'ready', live, plan: reFresh, groups: freshGroups, point: rePoint };
}

/**
 * Prepare the live secondary leaf WITHOUT touching the canvas.
 * @param {any} c
 * @returns {Promise<any>}
 */
async function prepareSecondaryOverlay(c) {
  const sec = secondaryBucket(c).secondary;
  if (!sec) return { status: 'skipped' };
  const live = sec.owner;
  if (!live.isLive()) return { status: 'stale' };
  let plan = null;
  try {
    plan = buildSecondaryPlan(c);
  } catch (error) {
    notifyPreflightFailure(c, `보조 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
  if (!plan) return { status: 'skipped' };
  if (!isLiveFor(plan, live)) return { status: 'stale' };
  try {
    const groups = await resolveSecondaryArt(c, plan);
    const current = secondaryBucket(c).secondary;
    if (!current || current.owner !== live || !live.isLive()) return { status: 'stale' };
    const point = secondaryRenderPoint(c);
    const fresh = buildSecondaryPlan(c, point);
    if (!fresh || !isLiveFor(fresh, live)) return { status: 'stale' };
    if (packIdOf(c) === 1 && omittedSecondaryArt(fresh, groups).length > 0) {
      return await recheckSecondaryArt(c, live, fresh);
    }
    // Required-art preflight over the fresh plan (missing children
    // fail BEFORE the adapter touches the canvas, so the committed
    // base frame is retained instead of a partial overlay).
    assertSecondaryArtReady(c, fresh, groups);
    stateOf(c).assets.lastPreflightFailure = null;
    return { status: 'ready', live, plan: fresh, groups, point };
  } catch (error) {
    notifyPreflightFailure(c, `보조 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
}

/**
 * Synchronous commit of a prepared secondary leaf (zero awaits).
 * @param {any} c
 * @param {any} prepared
 * @returns {any}
 */
function commitSecondaryOverlay(c, prepared) {
  const pack1 = packIdOf(c) === 1;
  return paintPlan(secondaryCanvasAdapter(c, prepared.groups, {
    nativeInclusiveLines: pack1,
    nativePens565: pack1 && prepared.plan.kind === 'help-menu',
    nativeAlphaRects: pack1,
  }), prepared.plan, prepared.live);
}

/**
 * Prepare and synchronously paint the live secondary leaf (zero awaits
 * between the prepared art and the adapter writes).
 * @param {any} c
 * @returns {Promise<any>}
 */
async function paintSecondaryOverlay(c) {
  const pre = await prepareSecondaryOverlay(c);
  if (pre.status !== 'ready') return { status: pre.status };
  if (!secondaryBucket(c).secondary || secondaryBucket(c).secondary.owner !== pre.live || !pre.live.isLive()) {
    return { status: 'stale' };
  }
  try {
    const out = commitSecondaryOverlay(c, pre);
    stateOf(c).assets.lastPreflightFailure = null;
    return { status: out, point: pre.point };
  } catch (error) {
    notifyPreflightFailure(c, `보조 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
}

// ---------------------------------------------------------------------------
// Minimap toggle
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @param {any} session
 * @returns {{ selecting: boolean, idle: boolean }}
 */
function minimapContext(c, session) {
  try {
    const snap = session && !stateOf(c)?.session?.halt ? session.snapshot() : null;
    return {
      selecting: Boolean(snap && !snap.error && snap.wait === 'select' && snap.select !== null),
      idle: Boolean(snap && snap.error == null && isRoomIdle(snap)),
    };
  } catch {
    /* expected: a halted session rejects snapshot reads */
    return { selecting: false, idle: false };
  }
}

/**
 * Queue one menu cursor key with the B88 native/patched slot rule.
 * Patched replaces the stored key; strict-original keeps the first key.
 * @param {any} c
 * @param {any} input
 * @param {any} key
 * @param {string} site
 * @param {number} nativeKey
 * @returns {boolean}
 */
function queueMenuCursorKey(c, input, key, site, nativeKey) {
  if (!input?.queueKey) return false;
  const patched = patchOn(c, 'ROP1-B88');
  const replaced = input.key !== null;
  if (!patched && replaced) return false;
  if (!input.queueKey(key)) return false;
  if (patched && replaced) firePatch(c, 'ROP1-B88', site, { nativeKey });
  return true;
}

/**
 * Queue the deferred Pack-1 MiniMap key at the room-idle boundary.
 * @param {any} c
 * @param {boolean} keyboard
 * @param {any} keyIdentity
 * @returns {boolean}
 */
function queueMinimapOpen(c, keyboard, keyIdentity) {
  const session = sessionOf(c);
  const snap = session.snapshot();
  if (stateOf(c).session.paused || stateOf(c).session.halt || secondaryBucket(c).secondary !== null
    || !c?.gate?.isCurrent(requestOf(c))) return false;
  // Approved ROP1-B88 (S05-01, round 8): the APK keeps the first stored key (GameFrame_KeyPressed 0x3dc70..0x3dc80); the port replaces it with '*'.
  // GameFrame_KeyPressed retains '*'; KeyProcess opens MiniMap only on
  // the next scheduled Process, after the global frame has advanced.
  const owner = c?.api?.currentNativeCursorOwner?.(true);
  if (!queueMenuCursorKey(c, owner?.input, { kind: 'menu', nativeKey: 42, startedAt: rop1WallNow(c), ...keyIdentity }, 'toggleMinimap.nativeKey', 42)) return false;
  stateOf(c).quicksave.pendingNativeQuickSave = null;
  menuBucket(c).pendingNativeMenuOpen = {
    session, request: requestOf(c), timer: timersBucket(c).timerRun, mapId: snap.mapId, kind: 'minimap', keyboard,
  };
  return true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function minimapEntryBlocked(c) {
  if (c?.api?.terminalOwnsCanvas?.() || c?.api?.quickSaveOwnsInput?.()) return true;
  // The notebook owns input exclusively; it never stacks under the minimap.
  if (nativeMenuOf(c)?.isOpen()) {
    notifyLane(c, '수첩 메뉴를 먼저 닫으세요.');
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function minimapDecisionFor(c) {
  // Current-session context, read-only: transferDraft plus a live selecting
  // snapshot plus room-idle (the GameFrame-only '*' owner).
  const context = minimapContext(c, sessionOf(c));
  return minimapToggleDecision({
    inGame: true,
    hasMg: false,
    minimapOpen: false,
    transferOpen: menuBucket(c).transferDraft !== null,
    selecting: context.selecting,
    idle: context.idle,
  }, c?.api?.keyContextAllows);
}

/** Toggle the minimap modal (legal gameplay context only).
 * @param {any} c
 * @param {{ keyboard?: boolean }} [options]
 * @param {any} [keyEvent]
 * @returns {void}
 */
function toggleMinimap(c, { keyboard = false } = {}, keyEvent = null) {
  const keyIdentity = keyEvent && typeof keyEvent === 'object'
    ? { code: keyEvent.code, keyChar: keyEvent.key } : null;
  if (minimapEntryBlocked(c)) return;
  const minimap = minimapOf(c);
  // Close always allowed (same decision as the key path's minimapOpen gate).
  if (minimap?.isOpen()) {
    unlockAudioLane(c);
    minimap.toggle();
    return;
  }
  if (screenOf(c) !== 'game' || stateOf(c)?.minigame?.mg) return;
  if (!minimapDecisionFor(c)) return;
  unlockAudioLane(c);
  if (sessionOf(c)?.gamePack?.id === 1) {
    queueMinimapOpen(c, keyboard, keyIdentity);
    return;
  }
  minimap?.toggle();
}

// ---------------------------------------------------------------------------
// Notebook action runner and open/close ownership
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @param {any} error
 * @param {number} token
 * @param {string} [label]
 * @returns {void}
 */
function handleActionError(c, error, token, label = '작업') {
  if (error?.isHaltBoundary === true || error instanceof GameHaltError) {
    c?.api?.pauseWithBoundary?.(error, token);
    return;
  }
  notifyLane(c, `${label} 실패: ${error.message}`);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
}

/**
 * @param {any} c
 * @param {string} label
 * @returns {boolean}
 */
function modalOwnerBlocksAction(c, label) {
  if (stateOf(c).minigame?.mg) {
    notifyLane(c, '미니게임 중에는 메뉴를 사용할 수 없습니다.');
    return true;
  }
  if (minimapOf(c)?.isOpen()) {
    notifyLane(c, '미니맵을 먼저 닫으세요.');
    return true;
  }
  if (nativeMenuOf(c)?.isOpen() && !MENU_ACTION_ALLOW.has(label)) {
    notifyLane(c, '수첩 메뉴를 먼저 닫으세요.');
    return true;
  }
  if (stateOf(c).session.paused) {
    notifyLane(c, '일시정지 중입니다.');
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @param {string} label
 * @returns {boolean}
 */
function runActionBlocked(c, label) {
  if (screenOf(c) !== 'game' || !sessionOf(c) || stateOf(c).session.halt) return true;
  if (nativeTitleReturnOwnsInputLane(c)) return true;
  // Terminal ingress (owner-held OR typed pending before preflight, OR a
  // retained paint retry) owns generic input: only the deferred typed
  // completions ('gameover'/'menu', validated by their drains after a real
  // final paint) may run. Global paint/input serialization below is kept.
  const terminalHeld = Boolean(c?.api?.terminalOwnsCanvas?.() || c?.api?.hasTypedTerminalPending?.());
  if (terminalHeld && label !== 'gameover' && label !== 'menu') return true;
  if (c?.api?.quickSaveOwnsInput?.()) return true;
  return modalOwnerBlocksAction(c, label);
}

/**
 * @param {any} c
 * @param {string} label
 * @param {(token: number) => void} thunk
 * @param {{ immediateMenu?: boolean, menuOwned?: boolean }} opts
 * @returns {void}
 */
function queueRunAction(c, label, thunk, opts) {
  const entry = /** @type {any} */ ({ label, thunk });
  if (opts.menuOwned === true) {
    const snap = nativeMenuOf(c).snapshot();
    entry.menuOwned = true;
    entry.session = sessionOf(c);
    entry.epoch = snap.epoch;
    entry.rev = snap.rev;
  }
  stateOf(c).input.pendingActions.push(entry);
}

/**
 * @param {any} c
 * @param {string} label
 * @param {(token: number) => void} thunk
 * @param {{ immediateMenu?: boolean, menuOwned?: boolean }} [opts]
 * @returns {void}
 */
function runAction(c, label, thunk, opts = {}) {
  if (packIdOf(c) === 1 && c?.api?.pack1InputLive && c.api.pack1InputLive() !== true) return;
  if (runActionBlocked(c, label)) return;
  if (paintOwnerOf(c)?.busy?.() && opts.immediateMenu !== true) {
    queueRunAction(c, label, thunk, opts);
    return;
  }
  const token = requestOf(c);
  try {
    thunk(token);
  } catch (error) {
    handleActionError(c, error, token, label);
  }
}

/**
 * Queued-thunk ownership check for the paint-gate drain.
 * @param {any} c
 * @param {any} entry
 * @returns {any}
 */
function takeOwnedAction(c, entry) {
  if (nativeTitleReturnOwnsInputLane(c)) return null;
  const snap = nativeMenuOf(c).snapshot();
  if (!menuQueueEntryValid(entry, sessionOf(c), snap.epoch, snap.rev)) return null;
  return entry;
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {{ ok: boolean, refMode: boolean, message?: string }}
 */
function notebookOpenMode(c, snap) {
  if (isRoomIdle(snap)) {
    // GameFrame_KeyPressed 0x3dc8c accepts during camera scrolling.
    // KeyProcess 0x3d7ac..0x3d7b4 defers the stored key until it ends.
    return { ok: true, refMode: false };
  }
  if (!isUnconfirmedChoiceSnapshot(snap)) return { ok: false, refMode: false, message: '지금은 수첩을 열 수 없습니다.' };
  // Narrow phase-9 extension: only the specific unconfirmed live select
  // owner may open the restricted reference notebook.
  const owner = c?.api?.syncChoiceOwner?.();
  if (!owner || owner.session !== sessionOf(c) || owner.id !== snap.select.id) {
    return { ok: false, refMode: false, message: '지금은 수첩을 열 수 없습니다.' };
  }
  return { ok: true, refMode: true };
}

/**
 * @param {any} c
 * @param {number} tab
 * @returns {number}
 */
function menuNativeKeyFor(c, tab) {
  // Approved ROP1-B88 (S05-01, round 8): the APK keeps the first stored key (GameFrame_KeyPressed 0x3dc70..0x3dc80); the port replaces it with this menu key.
  // GameFrame_KeyPressed @0x3dc8c only stores the key. The scheduled
  // GameFrame_Process resumes first, then KeyProcess @0x3d8f8 pauses
  // and opens the menu. Never charge/compensate a synthetic input delay.
  return tab === 1 ? 55 : tab === 2 ? 57 : -16;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {number} tab
 * @param {any} snap
 * @param {number} nativeKey
 * @returns {boolean}
 */
function pendingMenuOwnerMatches(c, owner, tab, snap, nativeKey) {
  if (owner?.session !== sessionOf(c) || owner.request !== requestOf(c)) return false;
  if (owner.timer !== timersBucket(c).timerRun || owner.mapId !== snap.mapId) return false;
  if (owner.tab !== tab || owner.kind != null) return false;
  const held = sessionOf(c).nativeCursorInput?.key;
  return held?.kind === 'menu' && held.nativeKey === nativeKey;
}

/**
 * Queue the deferred Pack-1 notebook key at the room-idle boundary.
 * @param {any} c
 * @param {number} tab
 * @param {boolean} keyboard
 * @param {any} keyIdentity
 * @param {any} snap
 * @returns {boolean}
 */
function queueNativeMenuOpen(c, tab, keyboard, keyIdentity, snap) {
  if (stateOf(c).session.paused || secondaryBucket(c).secondary !== null || !c?.gate?.isCurrent(requestOf(c))) return false;
  const nativeKey = menuNativeKeyFor(c, tab);
  if (pendingMenuOwnerMatches(c, menuBucket(c).pendingNativeMenuOpen, tab, snap, nativeKey)) return true;
  const cursor = c?.api?.currentNativeCursorOwner?.(true);
  if (!queueMenuCursorKey(c, cursor?.input, { kind: 'menu', nativeKey, startedAt: rop1WallNow(c), ...keyIdentity }, 'openNativeMenu.nativeKey', nativeKey)) return false;
  stateOf(c).quicksave.pendingNativeQuickSave = null;
  menuBucket(c).pendingNativeMenuOpen = {
    session: sessionOf(c), request: requestOf(c), timer: timersBucket(c).timerRun, mapId: snap.mapId, tab, keyboard,
  };
  return true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function notebookOpenBlocked(c) {
  if (screenOf(c) !== 'game' || !sessionOf(c) || stateOf(c).session.halt || stateOf(c).minigame?.mg) return true;
  if (c?.api?.quickSaveOwnsInput?.()) return true;
  if (!minimapOf(c)?.isOpen()) return false;
  // S06-sweep: no frame text for an ignored input while the minimap owns it; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (sessionOf(c)?.gamePack?.id !== 1) notifyLane(c, '미니맵을 먼저 닫으세요.');
  return true;
}

/**
 * Open the modal notebook (room-idle only; never over choice/popup/minigame).
 * @param {any} c
 * @param {number} [tab]
 * @param {{ keyboard?: boolean }} [options]
 * @param {any} [keyEvent]
 * @returns {boolean}
 */
function openNativeMenu(c, tab = 0, { keyboard = false } = {}, keyEvent = null) {
  const keyIdentity = keyEvent && typeof keyEvent === 'object'
    ? { code: keyEvent.code, keyChar: keyEvent.key } : null;
  if (notebookOpenBlocked(c)) return false;
  if (nativeMenuOf(c)?.isOpen()) return true;
  let snap;
  try {
    snap = sessionOf(c).snapshot();
  } catch {
    /* expected: a halted session rejects snapshot reads */
    return false;
  }
  const mode = notebookOpenMode(c, snap);
  if (!mode.ok) {
    if (mode.message) notifyLane(c, mode.message);
    return false;
  }
  if (sessionOf(c)?.gamePack?.id === 1 && !mode.refMode) {
    return queueNativeMenuOpen(c, tab, keyboard, keyIdentity, snap);
  }
  return commitNativeMenuOpen(c, tab, mode.refMode);
}

/**
 * Commit an admitted input at its owner boundary (Process or live choice).
 * @param {any} c
 * @param {number} tab
 * @param {boolean} refMode
 * @param {boolean} [paint]
 * @returns {boolean}
 */
function commitNativeMenuOpen(c, tab, refMode, paint = true) {
  const loop = frameLoopOf(c);
  if (sessionOf(c)?.gamePack?.id === 1 && loop?.nativeTimer) {
    loop.nativeTimer.period = MENU_CADENCE_MS; // GMenuFrame_Initialize 0x3b260
  }
  const menu = menuBucket(c);
  menu.pendingOverviewMenuPoint = null;
  menu.pendingItemMenuPoint = null;
  menu.pendingCharSelPoint = null;
  if (stateOf(c).choice?.choiceOwner) stateOf(c).choice.choiceOwner.pendingPoint = null;
  // ElementPointXY resets the raw touch slot; Cursor's OK latch survives.
  if (sessionOf(c)?.nativeCursorInput) sessionOf(c).nativeCursorInput.point = null;
  // Capture the running state BEFORE pausing: the paused timer/playtime
  // resume with the preserved remaining duration on ordinary return.
  const wasRunning = timersBucket(c).timerRun.running;
  c?.api?.pauseTimer?.();
  if (patchOn(c, 'ROP1-B233')) bankChoiceNotebookPlaytime(c, refMode);
  menu.menuRepaintWanted = null;
  // Original GMenuFrame_OnMsgGameMenu -> GMenuFrame_Initialize on every
  // notebook entry: Char_init(1,0), KW_init(0), Option_init, KW_initTemp.
  resetOverviewPresentation(c);
  nativeMenuOf(c).open(tab, { timerRunning: wasRunning, choiceRef: refMode });
  // The entry Process already owns the first menu paint. Start its 50ms
  // cadence here, not on the following RAF (which would lose that paint).
  if (sessionOf(c)?.gamePack?.id === 1) timersBucket(c).lastMenuTick = c?.api?.gameTouchClock?.() ?? rop1WallNow(c);
  nativeMenuOf(c).syncExternal({ mergeFirst: menu.armedCombineSlot, transferOpen: menu.transferDraft !== null });
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  if (paint) requestMenuPaintLane(c, requestOf(c));
  return true;
}

/**
 * Bank and pause playtime for a choice-reference notebook open (B233).
 * @param {any} c
 * @param {boolean} refMode
 * @returns {void}
 */
function bankChoiceNotebookPlaytime(c, refMode) {
  // Approved ROP1-B233 (S18-V02): a choice-reference notebook pauses the
  // play-time clock on open; this records that this menu owned the pause so a
  // pause inherited from elsewhere stays in force when the menu closes.
  // Approved ROP1-B233 (S18-V02): the APK EventMgr choice path opens the same
  // GMenuFrame from an unconfirmed choice without GameFrame_PlaytimePause(1)
  // (EventMgr_KeyPressed 0x37a04..0x37a34 -> GMenuFrame_OnMsgGameMenu 0x3b2b8
  // or GMenuFrame_OpenShortMenu 0x3b26c), while GameFrame_KeyProcess pauses at
  // 0x3d900 before the room notebook. The corrected port treats the choice
  // notebook and the 7 / 9 short menus like the room notebook: bank the
  // running span and pause the clock (closeNativeMenu restarts it on return).
  // A pause already in force at open stays in force afterwards.
  const timers = timersBucket(c);
  if (typeof timers.playtimeMs !== 'number') return;
  const wasPaused = timers.retainedNativePlaytimePaused === true;
  const wall = playtimeNow(c);
  if (!wasPaused && typeof timers.lastPlaytimeTick === 'number' && timers.lastPlaytimeTick) {
    timers.playtimeMs += Math.max(0, wall - timers.lastPlaytimeTick);
  }
  timers.lastPlaytimeTick = wall;
  if (!wasPaused) timers.retainedNativePlaytimePaused = true;
  // Only a pause this menu installed is restarted at its close; the room
  // notebook keeps the native GameFrame_Process resume path instead.
  timers.retainedNativeChoiceRefPlaytime = !wasPaused && refMode === true;
  firePatch(c, 'ROP1-B233', 'commitNativeMenuOpen.playtimePause', { refMode });
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function referenceShortcutBlocked(c) {
  if (screenOf(c) !== 'game' || !sessionOf(c) || stateOf(c).session.halt || stateOf(c).minigame?.mg) return true;
  if (c?.api?.quickSaveOwnsInput?.()) return true;
  if (minimapOf(c)?.isOpen() || nativeMenuOf(c)?.isOpen() || stateOf(c).session.paused) return true;
  return false;
}

/**
 * Reference shortcut entry, split by caller context (ordinary vs pending-choice).
 * @param {any} c
 * @param {string} action
 * @param {{ keyboard?: boolean }} [options]
 * @param {any} [keyEvent]
 * @returns {boolean}
 */
function openReferenceShortcut(c, action, { keyboard = false } = {}, keyEvent = null) {
  const kind = shortMenuLeafFor(action);
  if (kind === null) return false;
  if (referenceShortcutBlocked(c)) return false;
  let snap;
  try {
    snap = sessionOf(c).snapshot();
  } catch {
    /* expected: a halted session rejects snapshot reads */
    return false;
  }
  const ref = isUnconfirmedChoiceSnapshot(snap);
  if (!isRoomIdle(snap) && !ref) return false;
  if (!ref) {
    // Ordinary idle: overview tab 1/2 only (no openSecondary).
    return openNativeMenu(c, kind === 'char' ? 1 : 2, { keyboard }, keyEvent);
  }
  if (!openNativeMenu(c, kind === 'char' ? 1 : 2)) return false;
  // Pending-choice shortcut (OpenShortMenu): the char entry has no count
  // guard, so a zero-character choice mounts the empty leaf. Pack 1 only
  // (openSecondary enforces the pack gate); other packs keep refusing.
  return openSecondary(c, kind, {
    phase: 'ingame',
    returnTo: { type: 'overview' },
    allowEmptyCharList: kind === 'char',
  });
}

/**
 * Restore the pre-action armed tuple (B148/B166/B226 helper).
 * @param {any} c
 * @returns {void}
 */
function restoreArmedTuple(c) {
  const restored = restorePopupArmedTuple(sessionOf(c));
  if (!restored) return;
  const menu = menuBucket(c);
  menu.armedUseSlot = restored.armedUseSlot;
  menu.useCursorArmed = restored.useCursorArmed;
}

/** Drop stale menu drafts whenever the owner closes (never leak a modal).
 * @param {any} c
 * @returns {void}
 */
function clearMenuDrafts(c) {
  const menu = menuBucket(c);
  const session = sessionOf(c);
  // Approved ROP1-B166 (S12-02): closing the notebook while the 전달 picker
  // is up transfers nothing, so the pre-전달 item state comes back. A halted
  // session is left untouched (teardown may run after a VM error).
  if (patchOn(c, 'ROP1-B166') && menu.transferDraft !== null && session?.error == null
    && session?.gamePack?.id === 1) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B166', 'clearMenuDrafts.transfer', null);
  }
  menu.transferDraft = null;
  // Approved ROP1-B226 (S11-V01): the APK drops the room's armed item when the notebook closes over the armed 조합 picker; the port restores it.
  // The APK needs the CLR that leaves the picker first
  // (keyPressed_SelectMerger 0x4b5d8 -16 -> 0x4b620), which changes no
  // item, so the pre-조합 armed item comes back on this no-change exit too.
  if (patchOn(c, 'ROP1-B226') && menu.armedCombineSlot !== null && session?.error == null
    && session?.gamePack?.id === 1) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B226', 'clearMenuDrafts.combine', null);
  }
  // Approved ROP1-B33 (S11-R4-01): the APK retains armed combine state across close and reopen; the port clears it.
  if (patchOn(c, 'ROP1-B33')) {
    if (menu.armedCombineSlot !== null) firePatch(c, 'ROP1-B33', 'clearMenuDrafts.clearCombine', null);
    menu.armedCombineSlot = null;
  }
  const acquire = acquireBucket(c);
  acquire.menuAcquireQueue = [];
  // Invalidate any pending acquisition draw/callback bound to the old
  // queue: a close/reopen must never let them touch the new owner.
  acquire.menuAcquireGen += 1;
  c?.api?.retireAcquireMount?.();
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: menu.armedCombineSlot, transferOpen: false });
}

/**
 * Publish a new menu-owned acquisition queue (bumps its identity).
 * @param {any} c
 * @param {Array<any>} entries
 * @returns {void}
 */
function setMenuAcquireQueue(c, entries) {
  const acquire = acquireBucket(c);
  acquire.menuAcquireQueue = entries;
  acquire.menuAcquireGen += 1;
  c?.api?.retireAcquireMount?.();
}

/** Close without restoring a new session (lifecycle teardown).
 * @param {any} c
 * @returns {boolean}
 */
function closeNativeMenuSilent(c) {
  const menu = menuBucket(c);
  stateOf(c).quicksave.pendingNativeQuitSave = null;
  stateOf(c).quicksave.quitSaveGen += 1;
  menu.pendingOverviewMenuPoint = null;
  menu.pendingItemMenuPoint = null;
  menu.pendingCharSelPoint = null;
  stateOf(c).title.pendingNativeTitleReturn = null;
  timersBucket(c).pendingRoomTimerResume = null;
  menu.pendingNativeMenuOpen = null;
  menu.menuRepaintWanted = null;
  const nativeMenu = nativeMenuOf(c);
  if (!nativeMenu?.isOpen()) return false;
  closeSecondary(c);
  clearMenuDrafts(c);
  nativeMenu.close(false);
  c?.renderer?.invalidate?.();
  const layer = c?.api?.ensureNativeMenuLayer?.();
  const doc = docOf(c);
  if (layer && doc) {
    try {
      coveredInertStore().delete(layer);
      mountNativeMenuLayer(doc, layer, nativeMenu.snapshot(), lastSnapOf(c), catalogsOf(c), {});
    } catch {
      /* expected: teardown is best-effort */
    }
  }
  stateOf(c).chrome.lastPanelSig = null;
  return true;
}

/**
 * Menu input changes state immediately. Pack1 retains the old picture until
 * the scheduled menu Render; other packs keep their immediate/busy retry.
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
function requestMenuPaint(c, token) {
  const nativeMenu = nativeMenuOf(c);
  if (!nativeMenu?.isOpen()) return;
  if (sessionOf(c)?.gamePack?.id === 1) {
    const snap = nativeMenu.snapshot();
    menuBucket(c).menuRepaintWanted = { epoch: snap.epoch, rev: snap.rev };
    return;
  }
  if (!paintOwnerOf(c)?.busy?.()) {
    c?.api?.renderGame?.(token);
    return;
  }
  const snap = nativeMenu.snapshot();
  menuBucket(c).menuRepaintWanted = { epoch: snap.epoch, rev: snap.rev };
}

/**
 * Restore the selected game period (B27/B82) after a notebook close.
 * @param {any} c
 * @returns {void}
 */
function restoreMenuPeriod(c) {
  const loop = frameLoopOf(c);
  if (sessionOf(c)?.gamePack?.id !== 1 || !loop?.nativeTimer) return;
  const patched = patchOn(c, 'ROP1-B27') || patchOn(c, 'ROP1-B82');
  // Approved ROP1-B27 (S10-03): the APK keeps the notebook's 50ms period when returning to a choice; the port restores gameTickMs.
  // Approved ROP1-B82 (S21-09): APK reference cancel keeps the menu rate; restore the selected game period.
  loop.nativeTimer.period = patched ? optionsBucket(c).gameTickMs : MENU_CADENCE_MS;
  if (patched) firePatch(c, 'ROP1-B27', 'closeNativeMenu.restorePeriod', { period: optionsBucket(c).gameTickMs });
}

/**
 * Finish the play-time side of an ordinary notebook close (B233).
 * @param {any} c
 * @param {boolean} [resumeChoiceRefPlaytime=false] Pre-close choice-reference return captured before nativeMenu.close(true) clears choiceRef.
 * @returns {boolean}
 */
function closeMenuPlaytime(c, resumeChoiceRefPlaytime = false) {
  // Approved ROP1-B233 (S18-V02): GMenuFrame_KeyPressed CLR 0x3b1b0 ->
  // EventMgr_OnMsgEvent 0x377f0 returns to the unconfirmed choice without a
  // clock call. Restart a play-time clock this notebook paused so only the
  // dwell is excluded; a pause already in force at open stays in force.
  const timers = timersBucket(c);
  const closeWall = sessionOf(c)?.gamePack?.id === 1
    ? playtimeNow(c)
    : Math.trunc(rop1WallNow(c));
  if (resumeChoiceRefPlaytime) {
    timers.retainedNativePlaytimeAnchor = closeWall;
    timers.retainedNativePlaytimePaused = false;
    timers.retainedNativeChoiceRefPlaytime = false;
    firePatch(c, 'ROP1-B233', 'closeNativeMenu.resumeChoiceRefPlaytime', null);
  }
  timers.lastPlaytimeTick = closeWall;
  return Boolean(resumeChoiceRefPlaytime);
}

/**
 * Native GameFrame return bookkeeping for a Pack-1 notebook close.
 * @param {any} c
 * @param {any} menu
 * @returns {void}
 */
function finishPack1MenuClose(c, menu) {
  // GameFrame's pause byte is process-lifetime BSS: title return and Continue
  // keep it (Approved ROP1-B120 clears it only when loader6 starts a new game).
  // Native GameFrame_Process @0x3dde4..0x3dde8 resumes on its next
  // scheduled process, not on the menu's input/close callback. Keep the
  // frozen value through this input; gameStep's guarded entry below
  // resumes once. Modal owners must remain paused.
  // Playtime also stays paused until Process when no gas timer is armed.
  // Installing GameFrame changes the period, not the outstanding menu
  // callback. Its next Process retains that already scheduled deadline.
  timersBucket(c).lastTick = timersBucket(c).lastMenuTick + MENU_CADENCE_MS - optionsBucket(c).gameTickMs;
  sessionOf(c).nativeCursorNeedsCheck = true;
  const idle = isRoomIdle(sessionOf(c).snapshot());
  // Ordinary GameFrame return re-arms its native firstDraw BGM call;
  // closing a choice reference menu does not install that room owner.
  if (idle) c?.api?.audioOwnerMarkNativeRoomReturn?.();
  timersBucket(c).pendingRoomTimerResume = idle && !timersBucket(c).timerRun.running
    ? { session: sessionOf(c), request: requestOf(c), timer: timersBucket(c).timerRun, playtime: true } : null;
  // Keep the notebook picture even without a gas timer. An unrelated
  // asset/input callback cannot paint the returned room before its tick.
  menu.menuRepaintWanted = { returnToRoom: true, session: sessionOf(c), request: requestOf(c) };
}

/**
 * Clear every pending notebook owner before a close.
 * @param {any} c
 * @param {any} menu
 * @param {any} nativeMenu
 * @returns {void}
 */
function clearMenuCloseState(c, menu, nativeMenu) {
  menu.pendingOverviewMenuPoint = null;
  menu.pendingItemMenuPoint = null;
  menu.pendingCharSelPoint = null;
  if (sessionOf(c)?.nativeCursorInput) sessionOf(c).nativeCursorInput.point = null;
  closeSecondary(c);
  clearMenuDrafts(c);
  nativeMenu.close(true);
  menu.menuRepaintWanted = null;
  c?.renderer?.invalidate?.();
  if (sessionOf(c)?.gamePack?.id === 1) finishPack1MenuClose(c, menu);
  else if (timersBucket(c).timerRun.remainingMs > 0 || timersBucket(c).timerRun.running) c?.api?.resumeTimer?.();
}

/** Ordinary close restores the same session; its next GameFrame_Process resumes the timer.
 * @param {any} c
 * @returns {boolean}
 */
function closeNativeMenu(c) {
  const menu = menuBucket(c);
  stateOf(c).quicksave.pendingNativeQuitSave = null;
  stateOf(c).quicksave.quitSaveGen += 1;
  const nativeMenu = nativeMenuOf(c);
  if (!nativeMenu?.isOpen()) return false;
  const timers = timersBucket(c);
  const choiceRefReturn = sessionOf(c)?.gamePack?.id === 1 && nativeMenu?.snapshot?.()?.choiceRef === true;
  const resumeChoiceRefPlaytime = Boolean(choiceRefReturn) && patchOn(c, 'ROP1-B233')
    && timers.retainedNativeChoiceRefPlaytime === true;
  restoreMenuPeriod(c);
  clearMenuCloseState(c, menu, nativeMenu);
  closeMenuPlaytime(c, resumeChoiceRefPlaytime);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  if (sessionOf(c)?.gamePack?.id !== 1 && !paintOwnerOf(c)?.busy?.()) c?.api?.renderGame?.(requestOf(c));
  c?.api?.focusCanvas?.();
  return true;
}

/**
 * The same USE facade for keyboard/DOM and an admitted ItemMenu Render.
 * @param {any} c
 * @param {number} slot
 * @returns {void}
 */
function applyMenuUseSlot(c, slot) {
  applyUseSlotState(c, slot);
  closeNativeMenu(c);
  if (sessionOf(c)?.gamePack?.id === 1) nativeMenuOf(c)?.setBagSel?.(0);
}

/**
 * @param {any} c
 * @param {number} slot
 * @returns {void}
 */
function applyUseSlotState(c, slot) {
  pickUseSlot(sessionOf(c), slot);
  const menu = menuBucket(c);
  menu.armedUseSlot = slot;
  menu.armedCombineSlot = null;
  menu.transferDraft = null;
  menu.useCursorArmed = true;
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: null, transferOpen: false });
  const detail = inspectItem(sessionOf(c), slot, catalogsOf(c));
  // S06-R30-01/S10-02/S11-R30-01/S05-V01: ItemPopupList_setUseItemMode 0x4b750 (setUseCursorIdx 0x2fecc + GameFrame_SetElementFunc 0x3dbbc + closeItemPopupList + ItemMenu_init) shows no text; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (packIdOf(c) !== 1 && detail) notifyLane(c, `${detail.name} 사용 선택: 조사 지점을 터치하세요.`);
}

/**
 * Inventory key callbacks commit synchronously, including while image
 * preflight is awaiting. Their changed epoch/revision retires that paint.
 * @param {any} c
 * @param {string} label
 * @param {(token: number) => void} thunk
 * @param {any} context
 * @returns {void}
 */
function runItemMenuEffectAction(c, label, thunk, context) {
  if (context == null) {
    runAction(c, label, thunk, {
      menuOwned: true,
      // ItemPopupList_select 0x4b7f4..0x4b804 and CharSelMenu_KeyPressed
      // 0x2fbf0..0x2fc04 commit Use and return to GameFrame in this callback.
      immediateMenu: packIdOf(c) === 1 && (itemMenuOwnsPoint(c) || charSelOwnsPoint(c)),
    });
    return;
  }
  if (!itemMenuActionAllowed(c, context, label)) return;
  try {
    thunk(context.request);
  } catch (error) {
    handleActionError(c, error, context.request, label);
  }
}

/**
 * @param {any} c
 * @param {any} context
 * @param {number} token
 * @returns {boolean}
 */
function menuActionLive(c, context, token) {
  const menu = nativeMenuOf(c);
  return context.request === token && context.session === sessionOf(c)
    && c?.gate?.isCurrent(context.request) === true
    && paintOwnerOf(c)?.isOwner?.(context.request) === true
    && context.epoch === menu.snapshot().epoch;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function menuActionInputFree(c) {
  return screenOf(c) === 'game' && !stateOf(c).session.halt && !stateOf(c).session.paused
    && !nativeTitleReturnOwnsInputLane(c) && !c?.api?.quickSaveOwnsInput?.()
    && !c?.api?.terminalOwnsCanvas?.() && !c?.api?.hasTypedTerminalPending?.()
    && !stateOf(c).minigame?.mg && !minimapOf(c)?.isOpen();
}

/**
 * @param {any} c
 * @param {any} context
 * @param {string} label
 * @returns {boolean}
 */
function itemMenuActionAllowed(c, context, label) {
  if (context !== menuBucket(c).admittedItemMenuRender || context == null) return false;
  if (!menuActionLive(c, context, requestOf(c))) return false;
  return itemMenuOwnsPoint(c) && MENU_ACTION_ALLOW.has(label) && menuActionInputFree(c);
}

/**
 * @param {any} c
 * @param {any} context
 * @returns {boolean}
 */
function charSelActionAllowed(c, context) {
  if (context !== menuBucket(c).admittedCharSelRender || context == null) return false;
  if (context.draft !== menuBucket(c).transferDraft) return false;
  if (!menuActionLive(c, context, requestOf(c))) return false;
  return charSelOwnsPoint(c) && menuActionInputFree(c);
}

/**
 * Only transfer-confirm inside an admitted CharSel Render bypasses paintbusy.
 * @param {any} c
 * @param {(token: number) => void} thunk
 * @param {any} context
 * @returns {void}
 */
function runCharSelTransferAction(c, thunk, context) {
  if (!charSelActionAllowed(c, context)) return;
  try {
    thunk(context.request);
  } catch (error) {
    handleActionError(c, error, context.request, 'transfer');
  }
}

// ---------------------------------------------------------------------------
// Notebook menu effect executor
// ---------------------------------------------------------------------------

/**
 * Route one menu intent through the validated facades.
 * @param {any} c
 * @param {any} result
 * @param {any} [renderContext]
 * @returns {void}
 */
function handleMenuEffect(c, result, renderContext = null) {
  if (!result || result.effect === 'none') return;
  const token = requestOf(c);
  const plan = resolveMenuAction(result, { combineFirst: menuBucket(c).armedCombineSlot });
  if (plan.op === 'none') return;
  if (plan.op === 'sync') {
    syncMenuEffect(c, result, token);
    return;
  }
  if (plan.op === 'notify-transfer-empty') {
    notifyTransferEmptyEffect(c);
    return;
  }
  if (plan.op === 'option-info') {
    // Original OptionMenu leaf (tab 3): selection, live effects and
    // keyboard-save/cancel-commit through the single owners.
    openSecondary(c, 'options', { phase: 'ingame', returnTo: { type: 'overview' } });
    return;
  }
  if (plan.op === 'fallback-panel') {
    const kind = plan.panel === 'chars' ? 'char' : plan.panel === 'keywords' ? 'keyword' : 'quit';
    openSecondary(c, kind, { phase: 'ingame', returnTo: { type: 'overview' } });
    return;
  }
  if (plan.op === 'retain') {
    retainMenuEffect(c, token);
    return;
  }
  if (plan.op === 'notice-exit-merge') {
    noticeExitMergeEffect(c, plan);
    return;
  }
  if (plan.op !== 'facade') return;
  facadeMenuEffect(c, plan, renderContext);
}

/**
 * @param {any} c
 * @param {any} result
 * @param {number} token
 * @returns {void}
 */
function syncMenuEffect(c, result, token) {
  if (result.effect === 'close-menu') {
    closeNativeMenu(c);
    return;
  }
  if ((result.effect === 'switch-tab' || (result.effect === 'select-tab' && result.choiceRef === true))
    && packIdOf(c) === 1) {
    resetOverviewPresentation(c);
  }
  if (result.effect === 'enter-bag' || result.effect === 'switch-tab' || result.effect === 'select-tab') {
    clearMenuPoints(c);
    restoreTabSwitchArming(c);
  }
  if (result.effect === 'close-popup' && packIdOf(c) === 1) {
    // ItemPopupList_keyPressed 0x4b898..0x4b8a0 calls CharMenu_init(1,0)
    // on popup CLR, resetting _charMenu selection/page without KeywordMenu.
    const bucket = secondaryBucket(c);
    bucket.overviewPresentation = overviewKeyboardTabChange(bucket.overviewPresentation, 1);
  }
  if (result.effect === 'to-overview') {
    menuBucket(c).pendingItemMenuPoint = null;
    menuBucket(c).pendingCharSelPoint = null;
  }
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, token);
}

/**
 * @param {any} c
 * @returns {void}
 */
function clearMenuPoints(c) {
  const menu = menuBucket(c);
  menu.pendingOverviewMenuPoint = null; // ElementPointXY or replacement overview
  menu.pendingItemMenuPoint = null;
  menu.pendingCharSelPoint = null;
}

/**
 * Restore the pre-tab item tuple and clear the combine arming.
 * @param {any} c
 * @returns {void}
 */
function restoreTabSwitchArming(c) {
  const menu = menuBucket(c);
  // Approved ROP1-B166 (S12-02): a notebook tab icon leaves the
  // CharSelMenu picker without a recipient (CharMenu_checkTouchPoint
  // 0x2f660), so the pre-전달 item state is restored before the tab.
  if (patchOn(c, 'ROP1-B166') && menu.transferDraft !== null
    && sessionOf(c)?.gamePack?.id === 1) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B166', 'handleMenuEffect.tabTransfer', null);
  }
  // Approved ROP1-B226 (S11-V01): the APK drops the room's armed item when a notebook tab icon leaves the armed 조합 picker; the port restores it.
  // GMenuFrame_checkPointGameMenuIcon 0x3b2c8 -> GMenuFrame_OnMsgGameMenu
  // 0x3b2b8 leaves the ingredient picker without combining anything,
  // so the item armed before 조합 is restored like the 조합 취소!
  // exit (ROP1-B148) instead of disappearing with the picker.
  if (patchOn(c, 'ROP1-B226') && menu.armedCombineSlot !== null
    && sessionOf(c)?.gamePack?.id === 1) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B226', 'handleMenuEffect.tabCombine', null);
  }
  menu.transferDraft = null;
  // ItemMenu_OnMsgOpen(1) initializes the bag. Approved ROP1-B32 (S11-R3-02):
  // the APK retains the armed combine ingredient across pointer tab changes;
  // the port clears it for enter-bag, switch-tab and select-tab.
  if (patchOn(c, 'ROP1-B32')) {
    if (menu.armedCombineSlot !== null) firePatch(c, 'ROP1-B32', 'handleMenuEffect.tabClearCombine', null);
    menu.armedCombineSlot = null;
  }
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: menu.armedCombineSlot, transferOpen: false });
}

/**
 * @param {any} c
 * @returns {void}
 */
function notifyTransferEmptyEffect(c) {
  const menu = menuBucket(c);
  // ItemPopupList_select clears use data before its disabled-transfer
  // gate (0x4b79c), even when the popup keeps the same owner.
  if (sessionOf(c)?.gamePack?.id === 1) savePopupArmedTuple(sessionOf(c), /** @type {any} */ ({ armedUseSlot: menu.armedUseSlot, useCursorArmed: menu.useCursorArmed }));
  if (sessionOf(c)?.gamePack?.id === 1) clearMenuTuple(sessionOf(c));
  // Approved ROP1-B148 (S11-01): the refused 전달 changed no item, so the
  // port restores the tuple the popup action found instead of dropping it.
  if (patchOn(c, 'ROP1-B148') && sessionOf(c)?.gamePack?.id === 1) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B148', 'handleMenuEffect.refusedTransfer', null);
  }
  // S11-V02: ItemPopupList_select 0x4b7c4 returns silently for the disabled 전달; no #status text.
  if (packIdOf(c) !== 1) notifyLane(c, '전달할 인물이 없습니다.');
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
function retainMenuEffect(c, token) {
  const menu = menuBucket(c);
  menu.pendingCharSelPoint = null; // ItemMenu_OnMsgOpen -> ElementPointXY
  // Transfer cancel (CharSelMenu 0x2fbb8..d4): the APK runs no new
  // initUseData and keeps the [type,slot,-1] tuple from transfer-open;
  // Approved ROP1-B166 (S12-02) instead restores the pre-전달 state.
  // 0x2fbc0 calls CharMenu_init(1,0) resetting _charMenu to 0.
  if (packIdOf(c) === 1) {
    const bucket = secondaryBucket(c);
    bucket.overviewPresentation = overviewKeyboardTabChange(bucket.overviewPresentation, 1);
  }
  // Approved ROP1-B166 (S12-02): CLR in CharSelMenu_KeyPressed
  // 0x2fbb8..0x2fbd4 leaves the picker without a recipient, so the port
  // restores the item state from before 전달 instead of the APK's stale
  // [type,slot,-1] / dropped armed item.
  if (patchOn(c, 'ROP1-B166') && menu.transferDraft !== null
    && sessionOf(c)?.gamePack?.id === 1) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B166', 'handleMenuEffect.pickerCancel', null);
  }
  menu.transferDraft = null;
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: menu.armedCombineSlot, transferOpen: false });
  // S11-V02 follow-up (round 27): CharSelMenu_KeyPressed 0x2fbb8..0x2fbd4
  // (CharMenu_init(1,0) + ItemMenu_setState(0) + ItemMenu_OnMsgOpen) shows
  // no text on cancel, so pack 1 writes no port-only sentence into the
  // status line; packs 2-6 keep it.
  if (packIdOf(c) !== 1) notifyLane(c, '전달을 취소했습니다.');
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, token);
}

/**
 * @param {any} c
 * @param {any} plan
 * @returns {void}
 */
function noticeExitMergeEffect(c, plan) {
  const menu = menuBucket(c);
  menu.armedCombineSlot = null;
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: null, transferOpen: menu.transferDraft !== null });
  // Approved ROP1-B148 (S11-01): the APK cleared the armed tuple at
  // ItemPopupList_select 0x4b79c even though 조합 취소 changed no item;
  // the port restores the item that was armed before the popup action.
  if (patchOn(c, 'ROP1-B148')) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B148', 'handleMenuEffect.mergeExit', null);
  }
  // General item notice (RTGM15): caller-proven save-family frame 80.
  nativeMenuOf(c)?.showNotice?.(menuUiText(c, plan.noticeId, '조합 취소!'), 'leaf', 'general', 80);
  notifyLane(c, menuUiText(c, plan.noticeId, '조합 취소!'), 'notebook');
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, requestOf(c));
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} renderContext
 * @returns {void}
 */
function facadeMenuEffect(c, plan, renderContext) {
  if (plan.facade === 'pickUseSlot') {
    const [slot] = plan.args;
    runItemMenuEffectAction(c, 'use-select', () => applyMenuUseSlot(c, slot), renderContext);
    return;
  }
  if (plan.facade === 'armCombineSlot') {
    applyArmCombineEffect(c, plan, renderContext);
    return;
  }
  if (plan.facade === 'combineItems') {
    applyCombineEffect(c, plan, renderContext);
    return;
  }
  if (plan.facade === 'disassembleItem') {
    applyDisassembleEffect(c, plan, renderContext);
    return;
  }
  if (plan.facade === 'openTransferSlot') {
    applyOpenTransferEffect(c, plan, renderContext);
    return;
  }
  if (plan.facade === 'transferItemTo') applyTransferToEffect(c, plan, renderContext);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} renderContext
 * @returns {void}
 */
function applyArmCombineEffect(c, plan, renderContext) {
  const [slot] = plan.args;
  runItemMenuEffectAction(c, 'combine', (actionToken) => {
    // Approved ROP1-B148 (S11-01): the APK clears the armed tuple here
    // (ItemPopupList_select 0x4b79c -> GameData_initUseData 0x3c298) and
    // never restores it after 조합 취소/조합불가능; the port saves it so
    // those two no-change exits can put the item back.
    if (patchOn(c, 'ROP1-B148')) {
      savePopupArmedTuple(sessionOf(c), /** @type {any} */ ({
        armedUseSlot: menuBucket(c).armedUseSlot,
        useCursorArmed: menuBucket(c).useCursorArmed,
      }));
    }
    armCombineSlot(sessionOf(c), slot);
    const menu = menuBucket(c);
    menu.armedCombineSlot = slot;
    menu.armedUseSlot = null;
    menu.transferDraft = null;
    menu.useCursorArmed = false;
    nativeMenuOf(c)?.setBagSel?.(0);
    nativeMenuOf(c)?.syncExternal?.({ mergeFirst: slot, transferOpen: false });
    // Approved ROP1-B128 (S11-01, round 14, narrowed round 27 S11-V01 round 3): a confirming input (OK or current-cell tap) only closes it; other taps continue (tab/other cell) or cancel.
    const text = menuUiText(c, plan.noticeId, '조합템을 선택하세요.');
    nativeMenuOf(c)?.showNotice?.(text, 'leaf', 'combine-instruction', 116);
    notifyLane(c, text, 'notebook');
    stateOf(c).chrome.lastPanelSig = null;
    syncChromeLane(c);
    requestMenuPaintLane(c, actionToken);
  }, renderContext);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} renderContext
 * @returns {void}
 */
function applyCombineEffect(c, plan, renderContext) {
  const [first, second] = plan.args;
  runItemMenuEffectAction(c, 'combine', (actionToken) => {
    let out;
    try {
      out = combineItems(sessionOf(c), catalogsOf(c), first, second);
    } catch (error) {
      combineFailureEffect(c, plan, error, actionToken);
      return;
    }
    // Native keyPressed_SelectMerger @0x4b61c: same/empty-slot confirm
    // is a silent no-op — the merge stays armed, no notice, no disarm.
    if (out && out.noop === true) {
      nativeMenuOf(c)?.syncExternal?.({ mergeFirst: menuBucket(c).armedCombineSlot, transferOpen: menuBucket(c).transferDraft !== null });
      stateOf(c).session.lastSnap = sessionOf(c).snapshot();
      stateOf(c).chrome.lastPanelSig = null;
      syncChromeLane(c);
      requestMenuPaintLane(c, actionToken);
      return;
    }
    combineSuccessEffect(c, plan, out, actionToken);
  }, renderContext);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} error
 * @param {number} token
 * @returns {void}
 */
function combineFailureEffect(c, plan, error, token) {
  // Failure clears the tuple and exits merge (RTGM16, state 0).
  clearMenuTuple(sessionOf(c));
  // Approved ROP1-B148 (S11-01): 조합불가능 consumed no item, so the
  // APK's entry clear at ItemPopupList_select 0x4b79c is rolled back.
  if (patchOn(c, 'ROP1-B148')) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B148', 'handleMenuEffect.combineFailure', null);
  }
  menuBucket(c).armedCombineSlot = null;
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: null, transferOpen: menuBucket(c).transferDraft !== null });
  // General item notice (RTGM16): caller-proven frame 80.
  nativeMenuOf(c)?.showNotice?.(menuUiText(c, plan.failNoticeId, '조합불가능'), 'leaf', 'general', 80);
  // S11-V02: onMsgFailMerge 0x4b494 shows only '조합불가능'; no error detail in #status.
  if (packIdOf(c) === 1) notifyLane(c, menuUiText(c, plan.failNoticeId, '조합불가능'), 'notebook');
  else notifyLane(c, `${menuUiText(c, plan.failNoticeId, '조합불가능')}: ${error.message}`);
  stateOf(c).session.lastSnap = sessionOf(c).snapshot();
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, token);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} out
 * @param {number} token
 * @returns {void}
 */
function combineSuccessEffect(c, plan, out, token) {
  // Success clears again on return and selects the result slot.
  clearMenuTuple(sessionOf(c));
  const menu = menuBucket(c);
  menu.armedUseSlot = null;
  menu.armedCombineSlot = null;
  menu.transferDraft = null;
  menu.useCursorArmed = false;
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: null, transferOpen: false });
  const snap = sessionOf(c).snapshot();
  stateOf(c).session.lastSnap = snap;
  c?.api?.syncPlacedBank?.(snap);
  nativeMenuOf(c)?.setBagSel?.(Math.max(0, snap.inventory.length - 1));
  // One original acquisition frame per output (type0: icon/name/
  // RTGM26, OK-only), keeping the success heading as a text notice.
  const heading = out.heading || menuUiText(c, plan.okHeadingId, '조합 성공!');
  setMenuAcquireQueue(c, [{ itemId: out.result }]);
  // S11-R30-01: processItemMerge 0x4b4b0 (0x4b580..0x4b5c4 -> ItemMenu_setNotifyItem -> EventMgr_setEvtPopup) shows only the '아이템 입수' box; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (packIdOf(c) !== 1) notifyLane(c, `${heading}: ${out.resultName}`);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, token);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} renderContext
 * @returns {void}
 */
function applyDisassembleEffect(c, plan, renderContext) {
  const [slot] = plan.args;
  runItemMenuEffectAction(c, 'disassemble', (actionToken) => {
    // Approved ROP1-B148 (S11-01): the APK clears the armed tuple at
    // ItemPopupList_select 0x4b79c before processItemDisAsm 0x4b67c; the
    // port saves it so 분해불가능 can put the unchanged item back.
    if (patchOn(c, 'ROP1-B148')) {
      savePopupArmedTuple(sessionOf(c), /** @type {any} */ ({
        armedUseSlot: menuBucket(c).armedUseSlot,
        useCursorArmed: menuBucket(c).useCursorArmed,
      }));
    }
    clearMenuTuple(sessionOf(c));
    let out;
    try {
      out = disassembleItem(sessionOf(c), catalogsOf(c), slot);
    } catch (error) {
      disassembleFailureEffect(c, plan, error, actionToken);
      return;
    }
    disassembleSuccessEffect(c, plan, out, actionToken);
  }, renderContext);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} error
 * @param {number} token
 * @returns {void}
 */
function disassembleFailureEffect(c, plan, error, token) {
  clearMenuTuple(sessionOf(c));
  // Approved ROP1-B148 (S11-01): 분해불가능 consumed no item, so the
  // APK's entry clear at ItemPopupList_select 0x4b79c is rolled back.
  if (patchOn(c, 'ROP1-B148')) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B148', 'handleMenuEffect.disassembleFailure', null);
  }
  // General item notice (RTGM17): caller-proven frame 80.
  nativeMenuOf(c)?.showNotice?.(menuUiText(c, plan.failNoticeId, '분해불가능'), 'leaf', 'general', 80);
  // S11-V02: processItemDisAsm 0x4b72c shows only '분해불가능'; no error detail in #status.
  if (packIdOf(c) === 1) notifyLane(c, menuUiText(c, plan.failNoticeId, '분해불가능'), 'notebook');
  else notifyLane(c, `${menuUiText(c, plan.failNoticeId, '분해불가능')}: ${error.message}`);
  stateOf(c).session.lastSnap = sessionOf(c).snapshot();
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, token);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} out
 * @param {number} token
 * @returns {void}
 */
function disassembleSuccessEffect(c, plan, out, token) {
  clearMenuTuple(sessionOf(c));
  const menu = menuBucket(c);
  menu.armedUseSlot = null;
  menu.armedCombineSlot = null;
  menu.transferDraft = null;
  menu.useCursorArmed = false;
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: null, transferOpen: false });
  const snap = sessionOf(c).snapshot();
  stateOf(c).session.lastSnap = snap;
  c?.api?.syncPlacedBank?.(snap);
  nativeMenuOf(c)?.setBagSel?.(Math.max(0, snap.inventory.length - 1));
  // One original acquisition frame per output in RDI3 order
  // (type0: icon/name/RTGM26, one OK each, no VM effects).
  const heading = out.heading || menuUiText(c, plan.okHeadingId, '분해 성공!');
  setMenuAcquireQueue(c, out.outputs.map(/** @param {any} entry @returns {any} */ (entry) => ({ itemId: entry.type })));
  // S11-R30-01: processItemDisAsm 0x4b67c (0x4b6a8..0x4b728 -> ItemMenu_setNotifyItem -> one output per OK via ItemMenu_checkGetItemList 0x4aca4) shows only the '아이템 입수' boxes; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (packIdOf(c) !== 1) notifyLane(c, `${heading}: ${out.outputs.map(/** @param {any} entry @returns {any} */ (entry) => entry.name).join(', ')}`);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, token);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} renderContext
 * @returns {void}
 */
function applyOpenTransferEffect(c, plan, renderContext) {
  const [slot] = plan.args;
  runItemMenuEffectAction(c, 'transfer', (actionToken) => {
    // Approved ROP1-B166 (S12-02): ItemPopupList_select 0x4b79c clears the
    // tuple and 0x4b808 writes [type,slot,-1] while CharSelMenu is open.
    // Snapshot the pre-전달 tuple (armed or cleared) plus the host room
    // flags so an exit without a recipient can put them back exactly.
    if (patchOn(c, 'ROP1-B166') && sessionOf(c)?.gamePack?.id === 1) {
      savePopupArmedTuple(sessionOf(c), /** @type {any} */ ({
        armedUseSlot: menuBucket(c).armedUseSlot,
        useCursorArmed: menuBucket(c).useCursorArmed,
      }), { includeCleared: true });
    }
    try {
      openTransferSlot(sessionOf(c), slot);
    } catch (error) {
      if (patchOn(c, 'ROP1-B166') && sessionOf(c)?.gamePack?.id === 1) restoreArmedTuple(c);
      throw error;
    }
    const menu = menuBucket(c);
    // S12-01: ItemPopupList_select clears the VM cursor to examine type
    // (0x4b79c -> setUseCursorIdx(-1) 0x2fecc) while CharSelMenu is open;
    // the host room flags must describe that tuple too, or the next room OK
    // takes the useTransferredItemOn branch and announces an item use for
    // an ordinary examine.
    if (sessionOf(c)?.gamePack?.id === 1) {
      menu.armedUseSlot = null;
      menu.useCursorArmed = false;
    }
    menu.transferDraft = { slot };
    menu.pendingCharSelPoint = null; // CharSel_OnMsgOpen -> ElementPointXY
    // ItemPopupList_select 0x4b80c..0x4b814 calls CharMenu_init(0,0),
    // resetting the shared _charMenu selection/page to 0.
    if (packIdOf(c) === 1) {
      const bucket = secondaryBucket(c);
      bucket.overviewPresentation = overviewKeyboardTabChange(bucket.overviewPresentation, 1);
    }
    // ItemPopupList_select@4b808 -> CharSel_OnMsgOpen@2faec does
    // not close the old ItemMenu popup; this entered Render retains it.
    if (renderContext) renderContext.openedTransfer = true;
    nativeMenuOf(c)?.syncExternal?.({ mergeFirst: menu.armedCombineSlot, transferOpen: true });
    // S12-02: CharSelMenu_OnMsgOpen 0x2faec installs the picker with no
    // message text, so pack 1 writes no port-only sentence into #status;
    // packs 2-6 keep it.
    if (packIdOf(c) !== 1) notifyLane(c, `${menuUiText(c, 10, '전달')}: 전달할 인물을 고르세요.`);
    stateOf(c).chrome.lastPanelSig = null;
    syncChromeLane(c);
    requestMenuPaintLane(c, actionToken);
  }, renderContext);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} renderContext
 * @returns {void}
 */
function applyTransferToEffect(c, plan, renderContext) {
  const draft = menuBucket(c).transferDraft;
  if (!draft) return;
  const { row } = plan;
  const applyTransfer = () => {
    if (sessionOf(c)?.gamePack?.id === 1 && menuBucket(c).transferDraft !== draft) return;
    const applied = transferItemTo(sessionOf(c), sessionOf(c).snapshot(), catalogsOf(c), draft.slot, row);
    // Approved ROP1-B166 (S12-02): a chosen recipient keeps the native
    // [type,slot,profile] result; drop the picker snapshot without rollback.
    if (patchOn(c, 'ROP1-B166')) discardPopupArmedTuple(sessionOf(c));
    const menu = menuBucket(c);
    menu.armedUseSlot = applied.slot;
    menu.armedCombineSlot = null;
    menu.transferDraft = null;
    menu.useCursorArmed = true;
    nativeMenuOf(c)?.syncExternal?.({ mergeFirst: null, transferOpen: false });
    const detail = inspectItem(sessionOf(c), applied.slot, catalogsOf(c));
    const recipient = getProfileName(catalogsOf(c), applied.profile);
    // S12-02: CharSelMenu_KeyPressed 0x2fbd8..0x2fc04 and CharSelMenu_Render
    // 0x2fb68 show no text on confirm, so pack 1 writes no port-only
    // sentence into #status; packs 2-6 keep it.
    if (packIdOf(c) !== 1) notifyLane(c, `선택: ${detail.name} + ${recipient} — 조사 지점을 터치하세요.`);
    closeNativeMenu(c);
  };
  if (renderContext != null && renderContext === menuBucket(c).admittedCharSelRender) {
    runCharSelTransferAction(c, applyTransfer, renderContext);
  } else {
    runItemMenuEffectAction(c, 'transfer', applyTransfer, renderContext);
  }
}

// ---------------------------------------------------------------------------
// Canvas pointer routing and retained render points
// ---------------------------------------------------------------------------

/** GMenuFrame only; ItemMenu and secondary leaves keep their own points.
 * @param {any} c
 * @returns {boolean}
 */
function overviewMenuOwnsPoint(c) {
  const menu = nativeMenuOf(c)?.snapshot();
  return sessionOf(c)?.gamePack?.id === 1 && menu?.open === true && !menu?.leaf
    && secondaryBucket(c).secondary === null;
}

/** Actual Pack1 ItemMenu callback, excluding GMenu and CharSelMenu.
 * @param {any} c
 * @returns {boolean}
 */
function itemMenuOwnsPoint(c) {
  const menu = nativeMenuOf(c)?.snapshot();
  return sessionOf(c)?.gamePack?.id === 1 && menu?.open === true && menu?.tab === 0 && menu?.leaf === true
    && secondaryBucket(c).secondary === null && menuBucket(c).transferDraft === null;
}

/** Actual Pack1 CharSel callback; draft identity separates owner replacements.
 * @param {any} c
 * @returns {boolean}
 */
function charSelOwnsPoint(c) {
  const menu = nativeMenuOf(c)?.snapshot();
  return sessionOf(c)?.gamePack?.id === 1 && menu?.open === true && menu?.tab === 0 && menu?.leaf === true
    && secondaryBucket(c).secondary === null && menuBucket(c).transferDraft !== null;
}

/**
 * Native ElementPointXY keeps the first stored X>0; B20 also keeps X=0.
 * @param {any} c
 * @returns {number}
 */
function retainedPointMinimum(c) {
  return patchOn(c, 'ROP1-B20') ? 0 : 1;
}

/**
 * @param {any} c
 * @param {any} logical
 * @returns {boolean}
 */
function queueOverviewMenuPoint(c, logical) {
  if (!overviewMenuOwnsPoint(c)) return false;
  const menu = nativeMenuOf(c).snapshot();
  const menuState = menuBucket(c);
  const next = { session: sessionOf(c), request: requestOf(c), epoch: menu.epoch, x: Math.trunc(logical.x), y: Math.trunc(logical.y) };
  if (menuState.pendingOverviewMenuPoint && (menuState.pendingOverviewMenuPoint.session !== next.session
    || menuState.pendingOverviewMenuPoint.request !== next.request
    || menuState.pendingOverviewMenuPoint.epoch !== next.epoch)) menuState.pendingOverviewMenuPoint = null;
  // Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
  const minimum = retainedPointMinimum(c);
  if (!((menuState.pendingOverviewMenuPoint?.x ?? -1) >= minimum)) {
    menuState.pendingOverviewMenuPoint = next;
    if (next.x === 0) firePatch(c, 'ROP1-B20', 'queueOverviewMenuPoint.keepZero', null);
  }
  return true;
}

/**
 * ElementPointXY@4df7c: release is inert. The APK keeps the first stored X>0.
 * Approved ROP1-B20 (S06-07): the port also keeps pending X=0.
 * @param {any} c
 * @param {any} logical
 * @returns {boolean}
 */
function queueItemMenuPoint(c, logical) {
  if (!itemMenuOwnsPoint(c)) return false;
  const menu = nativeMenuOf(c).snapshot();
  const menuState = menuBucket(c);
  const next = { session: sessionOf(c), request: requestOf(c), epoch: menu.epoch, x: Math.trunc(logical.x), y: Math.trunc(logical.y) };
  if (menuState.pendingItemMenuPoint && (menuState.pendingItemMenuPoint.session !== next.session
    || menuState.pendingItemMenuPoint.request !== next.request
    || menuState.pendingItemMenuPoint.epoch !== next.epoch)) menuState.pendingItemMenuPoint = null;
  // ElementPointXY@4df7c: release is inert. The APK keeps the first stored X>0.
  // Approved ROP1-B20 (S06-07): the port also keeps pending X=0.
  const minimum = retainedPointMinimum(c);
  if (!((menuState.pendingItemMenuPoint?.x ?? -1) >= minimum)) {
    menuState.pendingItemMenuPoint = next;
    if (next.x === 0) firePatch(c, 'ROP1-B20', 'queueItemMenuPoint.keepZero', null);
  }
  return true;
}

/**
 * Same native raw slot as ItemMenu, independent from ItemMenu's slot.
 * Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
 * @param {any} c
 * @param {any} logical
 * @returns {boolean}
 */
function queueCharSelPoint(c, logical) {
  if (!charSelOwnsPoint(c)) return false;
  const menu = nativeMenuOf(c).snapshot();
  const menuState = menuBucket(c);
  const next = {
    session: sessionOf(c), request: requestOf(c), epoch: menu.epoch,
    draft: menuState.transferDraft, x: Math.trunc(logical.x), y: Math.trunc(logical.y),
  };
  if (menuState.pendingCharSelPoint && (menuState.pendingCharSelPoint.session !== next.session
    || menuState.pendingCharSelPoint.request !== next.request
    || menuState.pendingCharSelPoint.epoch !== next.epoch
    || menuState.pendingCharSelPoint.draft !== next.draft)) menuState.pendingCharSelPoint = null;
  // Same native raw slot as ItemMenu, independent from ItemMenu's slot.
  // Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
  const minimum = retainedPointMinimum(c);
  if (!((menuState.pendingCharSelPoint?.x ?? -1) >= minimum)) {
    menuState.pendingCharSelPoint = next;
    if (next.x === 0) firePatch(c, 'ROP1-B20', 'queueCharSelPoint.keepZero', null);
  }
  return true;
}

/**
 * Resolve required preview art before a synchronous point changes its tab.
 * @param {any} c
 * @param {any} menu
 * @param {any} point
 * @returns {number}
 */
function overviewPointPaintTab(c, menu, point) {
  if (!overviewMenuOwnsPoint(c) || !point || point.x < 0 || point.session !== sessionOf(c)
    || point.request !== requestOf(c) || point.epoch !== menu.epoch || inCancel(point.x, point.y)) return menu.tab;
  const tab = overviewTabAt(point.x, point.y, menu.choiceRef === true);
  return tab >= 0 && nativeMenuOf(c).tabAvailable(tab) ? tab : menu.tab;
}

/**
 * @param {any} c
 * @param {number} tab
 * @param {any} snap
 * @returns {any}
 */
function currentOverviewPreview(c, tab, snap) {
  const sec = secondaryBucket(c).secondary;
  const overview = secondaryBucket(c).overviewPresentation;
  if (tab === 1) {
    // Approved ROP1-B114 (S11-02, round 10): the APK overwrites the shared _enAbledCharIdx list with state-1 transfer rows on item-popup open without restoring mode-1 rows after combine/disassemble; the port keeps transfer recipients separate and rebuilds state-1/state-2 character rows cleanly.
    const rows = buildCharacterRows(decodePacked2(snap?.switches?.char, 25), catalogsOf(c));
    return buildCharacterOverviewOps(/** @type {any} */ ({
      rows,
      selectedIndex: sec?.kind === 'char' ? sec.leaf.selectedIndex : overview.char.selectedIndex,
    }));
  }
  if (tab === 2) {
    return buildKeywordOverviewOps(/** @type {any} */ ({
      keywordStates: decodePacked2(snap?.switches?.keywords, 80),
      catalogs: catalogsOf(c),
      category: sec?.kind === 'keyword' ? sec.leaf.category : overview.keyword.category,
      selectedIndex: sec?.kind === 'keyword' ? sec.leaf.selectedIndex : overview.keyword.selectedIndex,
      enabledIds: sec?.kind === 'keyword' ? sec.leaf.enabledIds : overview.keyword.enabledIds,
      pendingCategory: sec?.kind === 'keyword' ? sec.leaf.pendingCategory : overview.keyword.pendingCategory,
      enabledSlots: sec?.kind === 'keyword' ? sec.leaf.enabledSlots : overview.keyword.enabledSlots,
    }));
  }
  return buildOptionsOverviewOps(/** @type {any} */ ({
    values: sanitizeProfileOptions(c, currentProfileLane(c)?.options),
    rtcmTexts: secondaryRtcm(),
    phase: 'ingame',
  }));
}

/**
 * @param {any} c
 * @param {any} prepared
 * @param {any} point
 * @param {number} token
 * @param {any} entered
 * @returns {boolean}
 */
function overviewPointMatches(c, prepared, point, token, entered) {
  if (point.session !== sessionOf(c) || point.request !== token || point.request !== requestOf(c)) return false;
  if (point.epoch !== prepared.epoch || !paintOwnerOf(c)?.isOwner?.(token) || !c?.gate?.isCurrent(token)) return false;
  if (!entered.open || entered.epoch !== prepared.epoch || entered.rev !== prepared.rev) return false;
  return entered.tab === prepared.tab && secondaryBucket(c).secondary === prepared.secondary;
}

/**
 * GMenu_Render checks the point BEFORE drawMap, unlike ItemMenu_Render.
 * @param {any} c
 * @param {any} prepared
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @returns {boolean}
 */
function beginOverviewMenuRender(c, prepared, token, scheduledCursorRender) {
  const menuState = menuBucket(c);
  const point = menuState.pendingOverviewMenuPoint;
  const entered = nativeMenuOf(c).snapshot();
  if (!scheduledCursorRender || !overviewMenuOwnsPoint(c)) return true;
  if (point !== prepared.overviewPoint) return false; // retain new point for the next owned attempt
  if (!point || point.x < 0) return true;
  if (!overviewPointMatches(c, prepared, point, token, entered)) return false;
  menuState.pendingOverviewMenuPoint = null;
  handleNativeMenuPointer(c, point); // GMenu callbacks have no ItemMenu facade admission
  const after = nativeMenuOf(c).snapshot();
  stateOf(c).session.lastSnap = sessionOf(c).snapshot();
  if (after.tab !== prepared.overviewPaintTab) throw new Error('GMenu preflighted tab changed');
  prepared.overviewRender = {
    session: sessionOf(c),
    request: token,
    entered,
    after,
    secondary: secondaryBucket(c).secondary,
    acquireGen: acquireBucket(c).menuAcquireGen,
    acquireHead: acquireBucket(c).menuAcquireQueue[0]?.itemId ?? null,
    sameOwner: overviewMenuOwnsPoint(c) && after.epoch === entered.epoch,
  };
  // Secondary OnMsgOpen may retain the outer epoch/rev. Invalidate its
  // previous receipt before the renderer await, without advancing the sequence.
  if (!prepared.overviewRender.sameOwner) invalidateMenuReceipt(c);
  // The entered GMenu callback finishes its preview even if OnMsgOpen installed a leaf.
  prepared.ops = describeNativeMenuDraw({ ...after, open: true, leaf: false, popupOpen: false }, lastSnapOf(c), catalogsOf(c),
    {
      transferOpen: false,
      transferList: [],
      transferDisabled: menuTransferDisabled(c),
      mergeFirst: after.mergeFirst,
      activeSecondary: null,
    });
  validateNativeMenuAssets(prepared.ops, prepared.assets);
  if (prepared.overview) {
    prepared.overview.preview = currentOverviewPreview(c, after.tab, lastSnapOf(c));
    validateOverviewArt(prepared.overview.preview, prepared.overview.groups, { hasFont: Boolean(c.renderer?.font) });
  }
  return true;
}

/**
 * @param {any} c
 * @returns {void}
 */
function invalidateMenuReceipt(c) {
  const menu = menuBucket(c);
  menu.menuPaintIdentity = { epoch: -1, rev: -1, seq: menu.menuPaintIdentity.seq };
  c?.api?.stampMenuPaintIdentity?.();
}

/**
 * Prepare a Render receipt only after the entire old commit is validated.
 * @param {any} c
 * @param {any} prepared
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @returns {any}
 */
function itemMenuRenderPoint(c, prepared, token, scheduledCursorRender) {
  const menuState = menuBucket(c);
  const point = menuState.pendingItemMenuPoint;
  if (!scheduledCursorRender || !itemMenuOwnsPoint(c) || !point) return null;
  if (point.request !== token || point.request !== requestOf(c) || point.session !== sessionOf(c)
    || point.epoch !== prepared.epoch || !paintOwnerOf(c)?.isOwner?.(token)) {
    menuState.pendingItemMenuPoint = null;
    return null;
  }
  // MainFrame_isTouchState tests X>=0; a negative point is not consumed.
  if (point.x < 0) return null;
  return {
    request: token,
    session: sessionOf(c),
    epoch: prepared.epoch,
    entered: nativeMenuOf(c).snapshot(),
    point,
    sameOwner: false,
  };
}

/**
 * Called only by a validated, scheduled CharSel canvas commit.
 * @param {any} c
 * @param {any} prepared
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @returns {any}
 */
function charSelRenderPoint(c, prepared, token, scheduledCursorRender) {
  const menuState = menuBucket(c);
  const point = menuState.pendingCharSelPoint;
  if (!scheduledCursorRender || !charSelOwnsPoint(c) || !point) return null;
  if (point.request !== token || point.request !== requestOf(c) || point.session !== sessionOf(c)
    || point.epoch !== prepared.epoch || point.draft !== menuState.transferDraft
    || !paintOwnerOf(c)?.isOwner?.(token)) {
    menuState.pendingCharSelPoint = null;
    return null;
  }
  if (point.x < 0) return null; // native isTouchState X>=0; leave negative slot
  return {
    request: token,
    session: sessionOf(c),
    epoch: prepared.epoch,
    draft: menuState.transferDraft,
    entered: nativeMenuOf(c).snapshot(),
    point,
    sameOwner: false,
    confirmMenu: null,
    reinitializedCharMenu: false,
  };
}

/**
 * Cached type-0 acquisition art was already resolved by this menu preflight.
 * @param {any} c
 * @param {any} prepared
 * @returns {any}
 */
function itemMenuAcquireAfterPoint(c, prepared) {
  const acquire = acquireBucket(c);
  if (acquire.menuAcquireQueue.length === 0) return null;
  const item = acquire.menuAcquireQueue[0].itemId;
  return {
    model: describeAcquisitionDraw({
      type: 0,
      itemId: item,
      name: getItemName(catalogsOf(c), item),
      common: getUiText(catalogsOf(c), 26),
    }),
    assets: { rmi: prepared.assets.rmi, rmgc: prepared.assets.rmgc },
    gen: acquire.menuAcquireGen,
    item,
  };
}

/**
 * @param {any} event
 * @returns {boolean}
 */
function plainEnterKey(event) {
  if (!event || event.defaultPrevented) return false;
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return false;
  return event.key === 'Enter' || event.code === 'Enter';
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function focusedNoticeOkTarget(c, event) {
  if (c?.api?.isEditableKeyTarget?.(event.target)) return false;
  const target = event.target;
  if (!target || target.isConnected !== true || target.disabled) return false;
  const doc = docOf(c);
  if (!doc || target !== doc.activeElement) return false;
  const noticeOk = menuBucket(c).nativeMenuLayer?.querySelector?.('button[data-menu-action="notice-ok"]');
  return target === noticeOk;
}

/**
 * @param {any} c
 * @param {string} noticeKind
 * @returns {boolean}
 */
function ackNoticeContextAllows(c, noticeKind) {
  if (screenOf(c) !== 'game' || !itemMenuOwnsPoint(c)) return false;
  if (acquireBucket(c).menuAcquireQueue.length > 0 || minimapOf(c)?.isOpen()) return false;
  if (!c?.gate?.isCurrent(requestOf(c))) return false;
  return nativeMenuOf(c).snapshot().noticeKind === noticeKind;
}

/**
 * ItemMenu_KeyPressed clears a general notice immediately; Render paints later.
 * @param {any} c
 * @param {any} event
 * @param {string} noticeKind
 * @returns {boolean}
 */
function ackFocusedNoticeEnter(c, event, noticeKind) {
  if (!plainEnterKey(event)) return false;
  if (!ackNoticeContextAllows(c, noticeKind) || !focusedNoticeOkTarget(c, event)) return false;
  // Stop native button activation from converting this key into a queued
  // point. The ordinary onNoticeOk pointer callback stays Render-owned.
  event.preventDefault();
  handleMenuEffect(c, nativeMenuOf(c).confirm());
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function ackFocusedItemNoticeEnter(c, event) {
  const ack = ackFocusedNoticeEnter(c, event, 'general');
  if (ack) firePatch(c, 'ROP1-B128', 'ackFocusedItemNoticeEnter.general', null);
  return ack;
}

/** Approved ROP1-B128 (S11-01, round 14): focused Enter on the combine
 * instruction only acknowledges/dismisses the popup once; the merge
 * selector remains armed on slot 0 without selecting.
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function ackFocusedCombineInstructionEnter(c, event) {
  const ack = ackFocusedNoticeEnter(c, event, 'combine-instruction');
  if (ack) firePatch(c, 'ROP1-B128', 'ackFocusedCombineInstructionEnter.notice', null);
  return ack;
}

/**
 * @param {any} c
 * @param {any} out
 * @param {any} renderContext
 * @returns {void}
 */
function menuEffectForPointer(c, out, renderContext) {
  if (renderContext != null && renderContext === menuBucket(c).admittedCharSelRender) {
    if (out?.effect === 'transfer-confirm') renderContext.confirmMenu = nativeMenuOf(c).snapshot();
    if (out?.effect === 'transfer-cancel' || out?.effect === 'switch-tab') renderContext.reinitializedCharMenu = true;
  }
  handleMenuEffect(c, out, renderContext);
}

/**
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {(out: any) => void} menuEffect
 * @returns {boolean}
 */
function handleNoticePointer(c, x, y, menuEffect) {
  // Pending common notices are modal above every leaf, each with its
  // native rule (native-common-notice-contract.md): saving consumes
  // every touch; completed/general notices acknowledge exactly once on
  // ANY delivered game-frame touch (forced -5 before coordinates, no
  // popup-rectangle hit test); per Approved ROP1-B128 (narrowed round 27
  // S11-V01, round 3) the combine instruction closes, then the same touch
  // continues like the APK: cancel soft key cancels, a tab icon switches,
  // another bag cell moves the cursor; only the confirming input (current
  // cell tap) is spent after closing.
  const snap = nativeMenuOf(c).snapshot();
  const noticeKind = snap.noticeKind;
  if (noticeKind === 'save-saving') {
    // Approved ROP1-B25 (S08-V01): the APK queues touch in save step2 and dismisses DONE before render presents it; the port ignores touch during save-saving so DONE requires a new input.
    if (patchOn(c, 'ROP1-B25')) firePatch(c, 'ROP1-B25', 'handleNativeMenuPointer.saveSaving', { x, y });
    return true;
  }
  if (noticeKind === 'save-done' || noticeKind === 'general') {
    // QuitMenu_Render 0x5bbe0 checks latched point in drawBg, calls
    // checkTouchPoint 0x5ba74 -> KeyPressForSave 0x5ba1c -> Select(1) 0x5b958
    // to dismiss completed step1 DONE in Render, not eagerly on tap.
    if (packIdOf(c) === 1 && secondaryBucket(c).secondary?.kind === 'quit' && noticeKind === 'save-done') {
      secondaryTouchAt(c, x, y);
      return true;
    }
    menuEffect(nativeMenuOf(c).confirm());
    return true;
  }
  if (noticeKind !== 'combine-instruction') return false;
  // Approved ROP1-B128 (S11-01, round 14, narrowed round 27 S11-V01 and
  // round 27 round 3): the correction now covers only the bug's own
  // condition — a confirming input (keyboard OK, or a tap on the
  // already-selected cell slot 0, which Menu_ProcessTouchTable 0x51e88
  // turns into -5 in the APK) closes the instruction and nothing else.
  // Every other tap continues like the APK
  // (ItemMenu_checkTouchPoint 0x4ab74: keyPressPopupMsg(-5) at 0x4abbc,
  // state 2 at 0x4abd4 then MainFrame_checkPointCancel 0x4abfc,
  // GMenuFrame_checkPointGameMenuIcon 0x4ac1c, Menu_ProcessTouchTable
  // 0x4ac44): the cancel soft key cancels the combine in the same tap
  // (-16 -> keyPressed_SelectMerger 0x4b5d8 -> RTGM15 조합 취소! +
  // closeItemPopupList, like one CLR), a tab icon switches the tab, an
  // other bag cell moves the cursor there (merge kept; state 2 arrows
  // already close and move on the keyboard path).
  menuEffect(nativeMenuOf(c).confirm());
  if (inCancel(x, y)) {
    menuEffect(nativeMenuOf(c).cancel());
    return true;
  }
  const atSlot = slotAt(x, y);
  const pack1Solo = packIdOf(c) === 1;
  // The bug's own condition: a tap on the already-selected cell only
  // closes (the APK sent -5 and combined at once). Dead-space taps also
  // just close; their fall-through below finds no control and returns.
  // Pack 1 only: packs 2-6 keep dismiss-only here.
  if (!pack1Solo) return true;
  if (patchOn(c, 'ROP1-B128') && (atSlot < 0 || atSlot === nativeMenuOf(c).snapshot().bagSel)) {
    firePatch(c, 'ROP1-B128', 'handleNativeMenuPointer.combineAck', { atSlot });
    return true;
  }
  return false;
}

/**
 * Inclusive/exclusive point-in-rect test. The APK's MainFrame_isPointInZone
 * 0x4db3c edges are inclusive; Approved ROP1-B136 (S08-01) uses strict upper
 * bounds so a shared row/column belongs to the next zone.
 * @param {number} x
 * @param {number} y
 * @param {{x: number, y: number, w: number, h: number}} rect
 * @param {boolean} exclusive
 * @returns {boolean}
 */
function pointInRect(x, y, rect, exclusive) {
  const inX = exclusive ? x >= rect.x && x < rect.x + rect.w : x >= rect.x && x <= rect.x + rect.w;
  const inY = exclusive ? y >= rect.y && y < rect.y + rect.h : y >= rect.y && y <= rect.y + rect.h;
  return inX && inY;
}

/**
 * First hit in a native tab strip (`x`/`w` fixed, `y0 + step * row` rows).
 * @param {number} x
 * @param {number} y
 * @param {{x: number, w: number, y0: number, step: number, h: number}} strip
 * @param {readonly number[]} rows
 * @param {boolean} exclusive
 * @returns {number}
 */
function tabStripHit(x, y, strip, rows, exclusive) {
  for (let k = 0; k < rows.length; k += 1) {
    const row = rows[k];
    const rect = { x: strip.x, y: strip.y0 + strip.step * row, w: strip.w, h: strip.h };
    if (pointInRect(x, y, rect, exclusive)) return row;
  }
  return -1;
}

/**
 * Overview tab-icon hit. Approved ROP1-B136 selects the edge ownership;
 * Approved ROP1-B165 (S10-03, Pack 1 only) lets the choice-reference overview
 * use the ordinary 30x22 zones for tabs 1/2 instead of the APK 15x15 leaf
 * strip (`GMenuFrame_checkTouchPoint` 0x3b39c..0x3b3e0 ->
 * `MainFrame_checkPointSelectList` 0x4dd04 13,95,15,15,22,5).
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {boolean} choiceRef
 * @param {number} packId
 * @returns {number}
 */
function overviewTabHit(c, x, y, choiceRef, packId) {
  const exclusive = patchOn(c, 'ROP1-B136');
  const grownChoiceTabs = patchOn(c, 'ROP1-B165') && packId === 1;
  if (!choiceRef) {
    if (exclusive) return overviewTabAt(x, y, false, packId);
    return tabStripHit(x, y, NATIVE_MENU.overviewTabTouch, OVERVIEW_TAB_ROWS, false);
  }
  if (grownChoiceTabs && exclusive) return overviewTabAt(x, y, true, packId);
  const strip = grownChoiceTabs ? NATIVE_MENU.overviewTabTouch : NATIVE_MENU.leafTabTouch;
  return tabStripHit(x, y, strip, CHOICE_REF_TAB_ROWS, exclusive);
}

/**
 * Overview preview/note hit. Approved ROP1-B136 selects strict upper bounds;
 * otherwise the native inclusive 130x130 `GMenuFrame_checkPointGameMenuNote`
 * 0x3a914 target (or the Approved ROP1-B216 per-tab union) is tested.
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {number|null} previewTab
 * @returns {boolean}
 */
function overviewBodyHit(c, x, y, previewTab) {
  if (patchOn(c, 'ROP1-B136')) return inOverviewContent(x, y, /** @type {any} */ (previewTab));
  const rect = (Number.isInteger(previewTab) && (/** @type {any} */ (previewTab)) >= 0 && NATIVE_MENU.overviewContentRects[(/** @type {any} */ (previewTab))])
    || NATIVE_MENU.overviewContent;
  return pointInRect(x, y, rect, false);
}

/**
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {any} snap
 * @param {(out: any) => void} menuEffect
 * @returns {boolean}
 */
function handleOverviewPointer(c, x, y, snap, menuEffect) {
  const packId = packIdOf(c);
  const tab = overviewTabHit(c, x, y, snap.choiceRef === true, packId);
  if (tab >= 0) {
    menuEffect(nativeMenuOf(c).touchTab(tab));
    return true;
  }
  // Approved ROP1-B216 (S05-T09): Pack 1 passes the visible preview tab so
  // the target includes the drawn bag/character/keyword edge; packs 2-6 and
  // the choice-reference branch keep the native note rectangle.
  const previewTab = patchOn(c, 'ROP1-B216') && packId === 1 ? snap.tab : null;
  const choiceRefAllowed = snap.choiceRef !== true || (patchOn(c, 'ROP1-B165') && packId === 1);
  if (choiceRefAllowed && overviewBodyHit(c, x, y, previewTab)) {
    // Approved ROP1-B165 (S10-03, Pack 1 only): the APK's choice-reference
    // branch never tests the 130x130 preview page (GMenuFrame_checkTouchPoint
    // 0x3b39c..0x3b3e0 skips GMenuFrame_checkPointGameMenuNote 0x3a914),
    // so a page tap is dead there; the improved Pack-1 port accepts it for
    // the enabled tabs 1/2 exactly like OK (confirm() keeps 0/3/4 inert).
    // Packs 2-6 keep the APK's inert page.
    // Approved ROP1-B147 (S08-01): the APK's note hit returns without MainFrame_initTouchPoint, so the same tap is handled again by the char tab's scroll halves and moves the tab highlight; the port handles the tap once.
    menuEffect(nativeMenuOf(c).confirm());
    if (patchOn(c, 'ROP1-B147')) {
      firePatch(c, 'ROP1-B147', 'handleNativeMenuPointer.noteOnce', { x, y });
      return true;
    }
    return false;
  }
  return true;
}

/**
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {(out: any) => void} menuEffect
 * @returns {boolean}
 */
function handleLeafTabPointer(c, x, y, menuEffect) {
  const snap = nativeMenuOf(c).snapshot();
  // Leaf tab-icon strip switches tabs back to overview — never while
  // the action popup owns input (ItemMenu_checkTouchPoint 0x4ab74
  // routes substate 1 straight to ItemPopupList_checkTouchPoint 0x4b93c).
  // Approved ROP1-B136 (S08-01): strict upper bounds on the icon list.
  // Approved ROP1-B209 (S05-T01): Pack 1 accepts the grown Keywords/Options
  // leaf zones.
  if (snap.popupOpen) return false;
  const tab = leafTabAt(c, x, y);
  if (tab < 0) return false;
  menuEffect(nativeMenuOf(c).touchTab(tab));
  return true;
}

/**
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {any} snap
 * @param {(out: any) => void} menuEffect
 * @returns {boolean}
 */
function handleTransferPointer(c, x, y, snap, menuEffect) {
  const pack1 = packIdOf(c) === 1;
  const zone = transferRowZone(c);
  // Approved ROP1-B136 (S08-01): strict upper bounds on the native rows.
  // Approved ROP1-B215 (S05-T08) / ROP1-B221 (S05-V01): Pack 1 uses the
  // composite CharMenu row (x68..170, rowY-4..rowY+15) ahead of the
  // scrollbar halves; packs 2-6 keep the 92x11 row.
  // Approved ROP1-B221 (S12-V01, round 22): Menu_ProcessTouchListPage
  // 0x51b8c..0x51c04 installs a zone only for the rows that exist on the
  // current page (getLinePerPage); an empty slot on the last page has no
  // row zone, so a press beside it falls through to MainFrame_checkScrollBar
  // (CharMenu_checkTouchPoint 0x2f654 -> 0x2f67c). Pack 1 tests only the
  // drawn recipients (the same list touchTransfer validates); packs 2-6
  // keep the native all-five-slot loop.
  const exclusive = patchOn(c, 'ROP1-B136');
  const inX = exclusive ? x >= zone.x && x < zone.x + zone.w : x >= zone.x && x <= zone.x + zone.w;
  const rowSlots = pack1 && patchOn(c, 'ROP1-B221') && typeof nativeMenuOf(c).transferRowsOnPage === 'function'
    ? nativeMenuOf(c).transferRowsOnPage()
    : 5;
  if (inX) {
    for (let r = 0; r < rowSlots; r += 1) {
      const top = 120 + 21 * r + zone.dy;
      const inY = exclusive ? y >= top && y < top + zone.h : y >= top && y <= top + zone.h;
      if (inY) {
        menuEffect(nativeMenuOf(c).touchTransfer(snap.transferPage * 5 + r));
        return true;
      }
    }
  }
  // Approved ROP1-B105 (S12-V01, round 9): the APK dispatches CharMenu scrollbar touch halves even when pageCount <= 1; the port requires pageCount > 1.
  const transferPages = typeof nativeMenuOf(c).transferPageCount === 'function'
    ? nativeMenuOf(c).transferPageCount()
    : Math.max(1, Math.ceil(menuRecipients(c).length / 5));
  if (patchOn(c, 'ROP1-B105') && transferPages <= 1) return true;
  // Approved ROP1-B210 (S05-T03): Pack 1 extends the lower half over the
  // drawn down arrow; packs 2-6 keep the native half.
  const halves = scrollBarHalfRects(175, 117, 88, /** @type {any} */ (pack1 && patchOn(c, 'ROP1-B210') ? 117 : null));
  /**
   * @param {any} half
   * @returns {boolean}
   */
  const inHalf = (half) => {
    const hitX = exclusive ? x >= half.x && x < half.x + half.w : x >= half.x && x <= half.x + half.w;
    const hitY = exclusive ? y >= half.y && y < half.y + half.h : y >= half.y && y <= half.y + half.h;
    return hitX && hitY;
  };
  // Approved ROP1-B136 (S08-01): strict upper bounds; the shared edge is DOWN.
  if (inHalf(halves.up)) {
    nativeMenuOf(c).move('up');
    requestMenuPaintLane(c, requestOf(c));
    return true;
  }
  if (inHalf(halves.down)) {
    nativeMenuOf(c).move('down');
    requestMenuPaintLane(c, requestOf(c));
    return true;
  }
  return true;
}

/**
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {(out: any) => void} menuEffect
 * @returns {boolean}
 */
function handlePopupPointer(c, x, y, menuEffect) {
  // Approved ROP1-B217 (S05-T10): Pack 1 uses the label/underline union;
  // packs 2-6 keep the native 26x11 label rectangle.
  const idx = popupAt(x, y, /** @type {any} */ (patchOn(c, 'ROP1-B217') ? packIdOf(c) : null));
  if (idx >= 0) {
    menuEffect(nativeMenuOf(c).touchPopup(idx));
    return true;
  }
  return true;
}

/**
 * Canvas pointer routing while the notebook owns input. Hit order:
 * cancel -> overview tabs/content -> leaf tab icons -> transfer rows ->
 * popup labels -> bag slots. Consumes the event.
 * @param {any} c
 * @param {any} logical
 * @param {any} [renderContext]
 * @returns {boolean}
 */
function handleNativeMenuPointer(c, logical, renderContext = null) {
  const menuEffect = /** @param {any} out @returns {any} */ (out) => menuEffectForPointer(c, out, renderContext);
  const x = logical.x;
  const y = logical.y;
  // Menu-owned acquisition queue: native ItemMenu_checkTouchPoint forces
  // OK before any slot/cancel coordinate check, so ANY delivered logical
  // game-canvas touch acknowledges exactly one current output.
  if (acquireBucket(c).menuAcquireQueue.length > 0) {
    c?.api?.ackMenuAcquire?.();
    return true;
  }
  if (handleNoticePointer(c, x, y, menuEffect)) return true;
  if (secondaryBucket(c).secondary) {
    secondaryTouchAt(c, x, y);
    return true;
  }
  if (inCancel(x, y)) {
    menuEffect(nativeMenuOf(c).cancel());
    return true;
  }
  const snap = nativeMenuOf(c).snapshot();
  if (!snap.leaf) {
    handleOverviewPointer(c, x, y, snap, menuEffect);
    return true;
  }
  if (handleLeafTabPointer(c, x, y, menuEffect)) return true;
  if (menuBucket(c).transferDraft !== null) return handleTransferPointer(c, x, y, snap, menuEffect);
  if (snap.popupOpen) return handlePopupPointer(c, x, y, menuEffect);
  const slot = slotAt(x, y);
  if (slot >= 0) menuEffect(nativeMenuOf(c).touchSlot(slot));
  return true;
}

// ---------------------------------------------------------------------------
// Menu composition preflight (assets resolved; no visible pixels)
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {{ safeGroup: (name: string) => any, loadUrls: (items: any) => Promise<any> }}
 */
function resolveNativeMenuAssets(c) {
  const safeGroup = /** @param {any} name @returns {any} */ (name) => {
    try { return childItemsOf(c, name); } catch { return null; }
  };
  const loadUrls = /** @param {any} items @returns {any} */ (items) => loadMenuImagesBounded(items, item => c.renderer.loadImage(item.url, item.format));
  return { safeGroup, loadUrls };
}

/**
 * @param {any} c
 * @param {any} safeGroup
 * @param {any} loadUrls
 * @returns {Promise<any>}
 */
async function loadNativeMenuGroups(c, safeGroup, loadUrls) {
  const [rmgmItems, rmniItems, rmntItems, rmiItems, rmgcItems, rpt1Items, rmnoItems] = [
    safeGroup('p/RMGM'), safeGroup('p/RMNI'), safeGroup('p/RMNT'),
    safeGroup('p/RMI'), safeGroup('p/RMGC'), safeGroup('c/RPT1'), safeGroup('s/RMNO'),
  ];
  let noteParts = null;
  try {
    const def = stateOf(c)?.assets?.sprites?.get?.('s/RCNO') ?? null;
    if (def) noteParts = directionParts(def, 0, 0, 1);
  } catch {
    /* expected: a missing sprite definition leaves the note unpaired */
    noteParts = null;
  }
  // The only real pending interval in the composition lives in awaits
  // like this one. Visible pixels are untouched throughout: the prior
  // complete frame stays presented until commitMenuComposition runs.
  const [rmgm, rmni, rmnt, rmi, rmgc, rpt1, noteImages] = await Promise.all([
    loadUrls(rmgmItems), loadUrls(rmniItems), loadUrls(rmntItems),
    loadUrls(rmiItems), loadUrls(rmgcItems), loadUrls(rpt1Items), loadUrls(rmnoItems),
  ]);
  return { rmgm, rmni, rmnt, rmi, rmgc, rpt1, noteImages, noteParts };
}

/**
 * @param {any} c
 * @param {Array<any>} entries
 * @param {any} rmgc
 * @returns {Array<any>}
 */
function decorateTransferEntries(c, entries, rmgc) {
  return entries.map((entry) => {
    let sexArt = null;
    try {
      const sex = getProfileSex(catalogsOf(c), entry.profile);
      const child = entry.state === 2 ? sex + 6 : sex;
      sexArt = Array.isArray(rmgc) ? rmgc[child] ?? null : null;
    } catch {
      /* expected: catalogs may lack a profile row */
      sexArt = null;
    }
    let skill = '';
    try { skill = getProfileSkill(catalogsOf(c), entry.profile); } catch { skill = ''; }
    return { ...entry, skill, sexArt };
  });
}

/**
 * @param {any} c
 * @param {any} now
 * @returns {any}
 */
function menuDrawTexts(c, now) {
  void now;
  return {
    uiText: /** @param {any} id @returns {any} */ (id) => menuUiText(c, id, ''),
    itemName: /** @param {any} type @returns {any} */ (type) => { try { return getItemName(catalogsOf(c), type); } catch { return ''; } },
    itemDsc: /** @param {any} type @returns {any} */ (type) => { try { return getItemDsc(catalogsOf(c), type); } catch { return ''; } },
    // Approved ROP1-B335 (S11-R30-03): the APK serves t/RTGM 5 '빈슬롯' verbatim in the empty-slot detail (drawDscBox 0x4adfc); the port serves '빈 슬롯' via getUiText and falls back to it.
    emptySlot: menuUiText(c, 5, '빈 슬롯'),
    // Approved ROP1-B381 (S08-02): the APK serves RTGM 6 '아이템가방' verbatim (drawDscBox 0x4add8); the port serves '아이템 가방' via getUiText and here in the fallback.
    bagName: menuUiText(c, 6, '아이템 가방'),
    profileName: /** @param {any} profile @returns {any} */ (profile) => { try { return getProfileName(catalogsOf(c), profile); } catch { return ''; } },
  };
}

/**
 * Build the base ops/texts and capture commit identity.
 * @param {any} c
 * @param {any} now
 * @param {any} loaded
 * @returns {any}
 */
function buildPreparedMenu(c, now, loaded) {
  const menuState = menuBucket(c);
  const acquire = acquireBucket(c);
  const secondaryAt = secondaryBucket(c).secondary;
  const overviewPoint = overviewMenuOwnsPoint(c) ? menuState.pendingOverviewMenuPoint : null;
  const overviewPaintTab = overviewPointPaintTab(c, now, overviewPoint);
  let list;
  let charSelCancelEntries = null;
  let ops;
  let texts;
  try {
    list = decorateTransferEntries(c, menuRecipients(c), loaded.rmgc);
    if (charSelOwnsPoint(c)) {
      // CharSel raw Cancel or a tab switch runs CharMenu_init(1,0) inside drawBg:
      // its entered callback paints the rebuilt state1+2 list this call.
      const liveSnap = sessionOf(c) && !stateOf(c).session.halt ? sessionOf(c).snapshot() : lastSnapOf(c);
      charSelCancelEntries = decorateTransferEntries(c, /** @type {any} */ (buildCharacterRows(decodePacked2(liveSnap?.switches?.char, 25), catalogsOf(c))), loaded.rmgc);
    }
    // Explicit active-secondary presentation: the live secondary
    // owner (leaf or detail) suppresses overview content in the base
    // notebook without mutating logical menu.tab/menu.leaf.
    const activeSecondary = secondaryAt && secondaryAt.phase === 'ingame'
      ? { kind: secondaryAt.kind ?? null }
      : null;
    const transferOpen = menuState.transferDraft !== null;
    ops = describeNativeMenuDraw({
      ...now,
      transferOpen,
      transferList: list,
      transferDisabled: menuTransferDisabled(c),
      mergeFirst: menuState.armedCombineSlot,
    }, lastSnapOf(c), catalogsOf(c), {
      transferOpen,
      transferList: list,
      transferDisabled: menuTransferDisabled(c),
      mergeFirst: menuState.armedCombineSlot,
      activeSecondary,
    });
    texts = menuDrawTexts(c, now);
    validateNativeMenuAssets(ops, {
      noteImages: loaded.noteImages,
      noteParts: loaded.noteParts,
      rmgm: loaded.rmgm,
      rmni: loaded.rmni,
      rmnt: loaded.rmnt,
      rmi: loaded.rmi,
      rmgc: loaded.rmgc,
      rpt1: loaded.rpt1,
      transferEntries: list,
    });
    if (charSelCancelEntries !== null) {
      const cancelOps = describeNativeMenuDraw({ ...now, transferPage: 0, transferSel: 0 },
        lastSnapOf(c), catalogsOf(c), { transferOpen: true, transferList: charSelCancelEntries });
      validateNativeMenuAssets(cancelOps, {
        noteImages: loaded.noteImages,
        noteParts: loaded.noteParts,
        rmgm: loaded.rmgm,
        rmni: loaded.rmni,
        rmnt: loaded.rmnt,
        rmi: loaded.rmi,
        rmgc: loaded.rmgc,
        rpt1: loaded.rpt1,
        transferEntries: charSelCancelEntries,
      });
    }
  } catch (error) {
    // Required-art backstop: clear diagnostic, no painted claim, no
    // visible change; the previous complete frame stands and the next
    // menu transition retries (rejected fetches are evicted, so the
    // retry genuinely re-requests).
    notifyPreflightFailure(c, `수첩 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
  return {
    status: 'ready',
    prepared: {
      epoch: now.epoch,
      rev: now.rev,
      tab: now.tab,
      ops,
      texts,
      assets: {
        noteImages: loaded.noteImages,
        noteParts: loaded.noteParts,
        rmgm: loaded.rmgm,
        rmni: loaded.rmni,
        rmnt: loaded.rmnt,
        rmi: loaded.rmi,
        rmgc: loaded.rmgc,
        rpt1: loaded.rpt1,
        transferEntries: list,
        charSelCancelEntries,
      },
      acquire: null,
      secondaryPre: null,
      notice: null,
      acquireGen: acquire.menuAcquireGen,
      acquireHead: acquire.menuAcquireQueue.length > 0 ? acquire.menuAcquireQueue[0].itemId : null,
      secondary: secondaryAt,
      overview: null,
      overviewPaintTab,
      overviewPoint,
    },
  };
}

/**
 * @param {any} c
 * @param {any} model
 * @returns {Promise<any>}
 */
async function resolveAcquisitionArt(c, model) {
  if (!model || model.kind !== 'native-acquisition') {
    throw new Error('획득 알림 원본 자료가 없습니다: 모델이 없습니다.');
  }
  const need = model.type === 1
    ? { group: 'p/_IMG_G_UI', child: 0, label: 'p/_IMG_G_UI' }
    : model.type === 2
      ? { group: 'p/RMKW', child: 0, label: 'p/RMKW' }
      : { group: 'p/RMI', child: model.itemId, label: 'p/RMI' };
  let iconItems = null;
  let rmgcItems = null;
  try {
    iconItems = childItemsOf(c, need.group);
    rmgcItems = childItemsOf(c, 'p/RMGC');
  } catch {
    throw new Error(`${need.label}·p/RMGC 원본 자료가 없습니다.`);
  }
  const iconItem = Array.isArray(iconItems) ? iconItems[need.child] ?? null : null;
  const arrowItem = Array.isArray(rmgcItems) ? rmgcItems[4] ?? null : null;
  if (!iconItem || !arrowItem) throw new Error(`${need.label}·p/RMGC 원본 자료가 없습니다.`);
  const [icon, arrow] = await Promise.all([
    c.renderer.loadImage(iconItem.url, iconItem.format),
    c.renderer.loadImage(arrowItem.url, arrowItem.format),
  ]);
  if (icon === null || icon === undefined || arrow === null || arrow === undefined) {
    throw new Error(`${need.label}·p/RMGC 원본 자료가 없습니다.`);
  }
  if (model.type === 1) {
    const gameUi = [];
    gameUi[0] = icon;
    const rmgc = [];
    rmgc[4] = arrow;
    return { gameUi, rmgc };
  }
  if (model.type === 2) {
    const rmkw = [];
    rmkw[0] = icon;
    const rmgc = [];
    rmgc[4] = arrow;
    return { rmkw, rmgc };
  }
  const rmi = [];
  rmi[model.itemId] = icon;
  const rmgc = [];
  rmgc[4] = arrow;
  return { rmi, rmgc };
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} prepared
 * @returns {Promise<any>}
 */
async function resolveAcquirePreflight(c, token, prepared) {
  const acquire = acquireBucket(c);
  if (prepared.acquireHead === null || !catalogsOf(c)) return { status: 'ready', acquire: null };
  let model = null;
  try {
    model = describeAcquisitionDraw({
      type: 0,
      itemId: prepared.acquireHead,
      name: getItemName(catalogsOf(c), prepared.acquireHead),
      common: getUiText(catalogsOf(c), 26),
    });
  } catch (error) {
    notifyPreflightFailure(c, `획득 알림 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
  if (!model) return { status: 'ready', acquire: null };
  try {
    const assets = await resolveAcquisitionArt(c, model);
    if (!c?.gate?.isCurrent(token)) return { status: 'stale' };
    if (prepared.acquireGen !== acquire.menuAcquireGen) return { status: 'stale' };
    if (acquire.menuAcquireQueue.length === 0 || acquire.menuAcquireQueue[0].itemId !== prepared.acquireHead) {
      return { status: 'stale' };
    }
    if (!nativeMenuOf(c)?.isOpen()) return { status: 'stale' };
    return { status: 'ready', acquire: { model, assets, gen: prepared.acquireGen, item: prepared.acquireHead } };
  } catch (error) {
    notifyPreflightFailure(c, `획득 알림 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
}

/**
 * Build one overview preview model for the visible tab.
 * @param {any} c
 * @param {number} tab
 * @param {any} liveSnap
 * @returns {any}
 */
function overviewPreviewForTab(c, tab, liveSnap) {
  if (tab === 1) {
    const charStates = decodePacked2(liveSnap?.switches?.char, 25);
    // Approved ROP1-B114 (S11-02, round 10): the APK overwrites the shared _enAbledCharIdx list with state-1 transfer rows on item-popup open without restoring mode-1 rows after combine/disassemble; the port keeps transfer recipients separate and rebuilds state-1/state-2 character rows cleanly.
    const rows = buildCharacterRows(charStates, catalogsOf(c));
    return buildCharacterOverviewOps(/** @type {any} */ ({
      rows,
      selectedIndex: secondaryBucket(c).overviewPresentation.char.selectedIndex,
    }));
  }
  if (tab === 2) {
    const overview = secondaryBucket(c).overviewPresentation.keyword;
    const keywordStates = decodePacked2(liveSnap?.switches?.keywords, 80);
    return buildKeywordOverviewOps(/** @type {any} */ ({
      keywordStates,
      catalogs: catalogsOf(c),
      category: overview.category,
      selectedIndex: overview.selectedIndex,
      enabledIds: overview.enabledIds,
      pendingCategory: overview.pendingCategory,
      enabledSlots: overview.enabledSlots,
    }));
  }
  const values = sanitizeProfileOptions(c, currentProfileLane(c)?.options);
  return buildOptionsOverviewOps(/** @type {any} */ ({ values, rtcmTexts: secondaryRtcm(), phase: 'ingame' }));
}

/**
 * Recheck ownership after the tab-2 gallery await.
 * @param {any} c
 * @param {number} token
 * @param {any} menuSnap
 * @param {any} now
 * @param {any} prepared
 * @returns {string | null}
 */
function overviewPreflightRecheck(c, token, menuSnap, now, prepared) {
  if (!c?.gate?.isCurrent(token)) return 'stale';
  if (prepared.acquireGen !== acquireBucket(c).menuAcquireGen) return 'stale';
  if (secondaryBucket(c).secondary !== prepared.secondary) return 'stale';
  const moved = nativeMenuOf(c).snapshot();
  if (!moved.open || moved.epoch !== menuSnap.epoch) return 'stale';
  if (moved.rev !== now.rev || moved.tab !== now.tab) return 'retry';
  return null;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} menuSnap
 * @param {any} now
 * @param {any} prepared
 * @param {any} loaded
 * @returns {Promise<any>}
 */
async function resolveOverviewPreflight(c, token, menuSnap, now, prepared, loaded) {
  const tab = prepared.overviewPaintTab;
  const hasPreview = (tab === 1 || tab === 2 || tab === 3) && !now.leaf;
  if (prepared.secondary || !hasPreview) return { status: 'ready', overview: null };
  try {
    if (!catalogsOf(c)) throw new Error('수첩 미리보기 자료가 없습니다: catalogs');
    const liveSnap = sessionOf(c) && !stateOf(c).session.halt ? sessionOf(c).snapshot() : lastSnapOf(c);
    const preview = overviewPreviewForTab(c, tab, liveSnap);
    let rmkw = null;
    if (tab === 2) {
      rmkw = await loadMenuImagesBounded(childItemsOf(c, 'p/RMKW') ?? [], item => c.renderer.loadImage(item.url, item.format));
      const failure = overviewPreflightRecheck(c, token, menuSnap, now, prepared);
      if (failure) return { status: failure };
    }
    const groups = {
      'p/RMGC': loaded.rmgc, 'p/RMKW': rmkw ?? [], 'p/RMGM': loaded.rmgm, 'c/RPT1': loaded.rpt1, rpt1: loaded.rpt1,
    };
    validateOverviewArt(preview, groups, { hasFont: Boolean(c.renderer?.font) });
    return { status: 'ready', overview: { preview, groups } };
  } catch (error) {
    if (error && /stale/i.test(String((/** @type {any} */ (error)).message ?? ''))) return { status: 'stale' };
    notifyPreflightFailure(c, `수첩 미리보기 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
}

/**
 * @param {any} c
 * @param {any} now
 * @returns {any}
 */
function resolveNoticePreflight(c, now) {
  if (!now.notice) return { status: 'ready', notice: null };
  try {
    const notice = describeCommonNoticeDraw({ text: now.notice, width: now.noticeWidth });
    if (!c.renderer?.font) throw new Error('native common notice: recovered bitmap font required');
    return { status: 'ready', notice };
  } catch (error) {
    notifyPreflightFailure(c, `알림 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} menuSnap
 * @param {any} now
 * @param {any} prepared
 * @param {any} loaded
 * @returns {Promise<any>}
 */
async function resolvePreparedExtras(c, token, menuSnap, now, prepared, loaded) {
  const acquire = await resolveAcquirePreflight(c, token, prepared);
  if (acquire.status !== 'ready') return acquire;
  let secondaryPre = null;
  if (prepared.secondary) {
    if (secondaryBucket(c).secondary !== prepared.secondary) return { status: 'stale' };
    secondaryPre = await prepareSecondaryOverlay(c);
    if (secondaryPre.status !== 'ready' && secondaryPre.status !== 'skipped') return secondaryPre;
    if (secondaryBucket(c).secondary !== prepared.secondary) return { status: 'stale' };
  }
  const overview = await resolveOverviewPreflight(c, token, menuSnap, now, prepared, loaded);
  if (overview.status !== 'ready') return overview;
  const notice = resolveNoticePreflight(c, now);
  if (notice.status !== 'ready') return notice;
  // A raw point does not bump the logical menu revision. Do not let a
  // replacement during asset awaits consume an unprepared tab.
  const livePoint = overviewMenuOwnsPoint(c) ? menuBucket(c).pendingOverviewMenuPoint : null;
  if (livePoint !== prepared.overviewPoint) return { status: 'retry' };
  return {
    status: 'ready',
    prepared: {
      ...prepared,
      acquire: acquire.acquire,
      secondaryPre,
      notice: notice.notice,
      overview: overview.overview,
    },
  };
}

/**
 * One latest-revision preflight attempt.
 * @param {any} c
 * @param {number} token
 * @param {any} menuSnap
 * @returns {Promise<any>}
 */
async function preflightMenuAttempt(c, token, menuSnap) {
  if (!c?.gate?.isCurrent(token)) return { status: 'stale' };
  const live = nativeMenuOf(c).snapshot();
  if (!live.open || live.epoch !== menuSnap.epoch) return { status: 'stale' };
  const { safeGroup, loadUrls } = resolveNativeMenuAssets(c);
  const loaded = await loadNativeMenuGroups(c, safeGroup, loadUrls);
  if (!c?.gate?.isCurrent(token)) return { status: 'stale' };
  const now = nativeMenuOf(c).snapshot();
  if (!now.open || now.epoch !== menuSnap.epoch) return { status: 'stale' };
  if (now.rev !== live.rev || now.tab !== live.tab) return { status: 'retry' };
  const built = buildPreparedMenu(c, now, loaded);
  if (built.status !== 'ready') return built;
  const extra = await resolvePreparedExtras(c, token, menuSnap, now, built.prepared, loaded);
  if (extra.status === 'retry') return { status: 'retry' };
  if (extra.status !== 'ready') return extra;
  if (!c?.gate?.isCurrent(token)) return { status: 'stale' };
  const moved = nativeMenuOf(c).snapshot();
  if (!moved.open || moved.epoch !== menuSnap.epoch) return { status: 'stale' };
  if (moved.rev !== now.rev || moved.tab !== now.tab) return { status: 'retry' };
  stateOf(c).assets.lastPreflightFailure = null;
  return { status: 'ready', prepared: extra.prepared };
}

/**
 * Prepare the full menu composition WITHOUT touching visible pixels.
 * @param {any} c
 * @param {number} token
 * @param {any} menuSnap
 * @returns {Promise<any>}
 */
async function preflightMenuComposition(c, token, menuSnap) {
  if (!menuSnap?.open) return { status: 'skipped' };
  // Latest-revision barrier: resolve assets, then commit only the newest
  // revision of the current epoch.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const out = await preflightMenuAttempt(c, token, menuSnap);
    if (out.status === 'retry') continue;
    return out;
  }
  return { status: 'superseded' };
}

// ---------------------------------------------------------------------------
// Synchronous composed commit
// ---------------------------------------------------------------------------

/**
 * Notebook paint via the Draw-List IR on fb565, legacy canvas fallback otherwise.
 * @param {any} renderer
 * @param {any} ops
 * @param {any} assets
 * @param {any} catalogs
 * @param {any} extra
 * @returns {void}
 */
function paintNotebookSurface(renderer, ops, assets, catalogs, extra) {
  if (renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.executeUiDrawList === 'function') {
    renderer.executeUiDrawList(notebookPlanToDrawList(ops, assets, catalogs, extra, renderer.font));
    return;
  }
  paintNativeMenu(renderer, ops, assets, catalogs, extra);
}

/**
 * Acquisition paint via the Draw-List IR on fb565, legacy canvas fallback otherwise.
 * @param {any} renderer
 * @param {any} model
 * @param {any} assets
 * @param {any} framePhase
 * @returns {void}
 */
function paintAcquireSurface(renderer, model, assets, framePhase) {
  if (renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.executeUiDrawList === 'function') {
    renderer.executeUiDrawList(acquisitionToDrawList(model, assets, framePhase, renderer.font));
    return;
  }
  paintAcquisition(renderer, model, assets, framePhase);
}

/**
 * Common-notice paint via the Draw-List IR on fb565, legacy canvas fallback otherwise.
 * @param {any} renderer
 * @param {any} notice
 * @returns {void}
 */
function paintNoticeSurface(renderer, notice) {
  if (renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.executeUiDrawList === 'function') {
    renderer.executeUiDrawList(commonNoticeToDrawList(notice, renderer.font));
    return;
  }
  paintCommonNotice(renderer, notice);
}

/**
 * @param {any} c
 * @param {any} prepared
 * @param {any} itemPoint
 * @returns {any}
 */
function paintItemMenuPoint(c, prepared, itemPoint) {
  // ItemMenu_Render@4b0bc: drawBack, then drawBg/checkTouchPoint,
  // then the still-entered callback draws its current bag/cancel/popup.
  paintNotebookSurface(c.renderer, prepared.ops, prepared.assets, prepared.texts, { nativeAlpha: true, part: 'back' });
  menuBucket(c).pendingItemMenuPoint = null;
  menuBucket(c).admittedItemMenuRender = itemPoint;
  try {
    handleNativeMenuPointer(c, itemPoint.point, itemPoint);
  } finally {
    menuBucket(c).admittedItemMenuRender = null;
  }
  const itemPointMenu = nativeMenuOf(c).snapshot();
  stateOf(c).session.lastSnap = sessionOf(c).snapshot();
  itemPoint.sameOwner = itemMenuOwnsPoint(c) && itemPointMenu.epoch === itemPoint.epoch;
  // Presentation ownership is the entered callback, even when its
  // effect installed GameFrame, GMenu or CharSelMenu for the NEXT call.
  const body = describeNativeMenuDraw({
    ...itemPointMenu,
    open: itemPoint.entered.open,
    tab: itemPoint.entered.tab,
    leaf: itemPoint.entered.leaf,
    // Only the TRANSFER action retains ItemMenu state1/popup in
    // this old callback. CharSelMenu owns the NEXT Process/Render.
    popupOpen: itemPoint.openedTransfer ? itemPoint.entered.popupOpen : itemPointMenu.popupOpen,
    popupSel: itemPoint.openedTransfer ? itemPoint.entered.popupSel : itemPointMenu.popupSel,
  }, lastSnapOf(c), catalogsOf(c), {
    mergeFirst: menuBucket(c).armedCombineSlot,
    transferOpen: false,
    transferDisabled: menuTransferDisabled(c),
    transferList: [],
  });
  paintNotebookSurface(c.renderer, body, prepared.assets, prepared.texts, { nativeAlpha: true, part: 'item' });
  return { itemPoint, itemPointMenu, acquire: itemMenuAcquireAfterPoint(c, prepared) };
}

/**
 * @param {any} c
 * @param {any} prepared
 * @param {any} charPoint
 * @returns {any}
 */
function paintCharSelPoint(c, prepared, charPoint) {
  // CharSel_Render@2fb68: back, checkTouchPoint inside drawBg,
  // then the still-entered CharMenu rows/underline/scrollbar/cancel.
  paintNotebookSurface(c.renderer, prepared.ops, prepared.assets, prepared.texts, { nativeAlpha: true, part: 'back' });
  menuBucket(c).pendingCharSelPoint = null;
  menuBucket(c).admittedCharSelRender = charPoint;
  try {
    handleNativeMenuPointer(c, charPoint.point, charPoint);
  } finally {
    menuBucket(c).admittedCharSelRender = null;
  }
  const charPointMenu = nativeMenuOf(c).snapshot();
  stateOf(c).session.lastSnap = sessionOf(c).snapshot();
  charPoint.sameOwner = charSelOwnsPoint(c) && menuBucket(c).transferDraft === charPoint.draft
    && charPointMenu.epoch === charPoint.epoch;
  // Cancel may install ItemMenu without changing the outer epoch/rev.
  // No body failure can leave its old CharSel receipt certifying ItemMenu.
  if (!charPoint.sameOwner) invalidateMenuReceipt(c);
  // Confirm resets the host transfer selection while installing GameFrame.
  // Native did not re-init CharMenu on this path: paint the selection at
  // its nested -5 call. Other point paths use their actual post-effect state.
  const selected = charPoint.confirmMenu ?? charPointMenu;
  const transferEntries = charPoint.reinitializedCharMenu
    ? prepared.assets.charSelCancelEntries : prepared.assets.transferEntries;
  const body = describeNativeMenuDraw({
    ...charPointMenu,
    open: charPoint.entered.open,
    tab: charPoint.entered.tab,
    leaf: charPoint.entered.leaf,
    transferPage: selected.transferPage,
    transferSel: selected.transferSel,
  }, lastSnapOf(c), catalogsOf(c), {
    transferOpen: true,
    transferList: transferEntries,
    transferDisabled: menuTransferDisabled(c),
  });
  paintNotebookSurface(c.renderer, body, { ...prepared.assets, transferEntries }, prepared.texts,
    { nativeAlpha: true, part: 'item' });
  return { charPoint, charPointMenu };
}

/**
 * @param {any} c
 * @param {any} prepared
 * @returns {any}
 */
function paintPlainBase(c, prepared) {
  const live = nativeMenuOf(c).snapshot();
  // HelpMenu_Render 0x49d70..88 checks PointXY before the notebook back.
  // Approved ROP1-B38 (S12-R2-02): retiring keyword frame keeps its old heading instead of projecting the new tab.
  const helpPoint = packIdOf(c) === 1 && secondaryBucket(c).secondary?.kind === 'help'
    ? secondaryRenderPoint(c) : null;
  const helpTab = helpPoint?.tab;
  const baseOps = helpTab !== undefined && choiceTabAvailable(live, helpTab)
    ? describeNativeMenuDraw({ ...live, tab: helpTab }, lastSnapOf(c), catalogsOf(c),
      { activeSecondary: { kind: secondaryBucket(c).secondary.kind } })
    : prepared.ops;
  paintNotebookSurface(c.renderer, baseOps, prepared.assets, prepared.texts,
    { nativeAlpha: packIdOf(c) === 1 });
  return {};
}

/**
 * @param {any} c
 * @param {any} prepared
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @returns {any}
 */
function paintMenuBase(c, prepared, token, scheduledCursorRender) {
  const itemPoint = itemMenuRenderPoint(c, prepared, token, scheduledCursorRender);
  if (itemPoint) return { status: 'painted', ...paintItemMenuPoint(c, prepared, itemPoint) };
  const charPoint = charSelRenderPoint(c, prepared, token, scheduledCursorRender);
  if (charPoint) return { status: 'painted', ...paintCharSelPoint(c, prepared, charPoint) };
  return { status: 'painted', ...paintPlainBase(c, prepared) };
}

/**
 * @param {any} c
 * @param {any} prepared
 * @param {any} live
 * @param {any} overviewRender
 * @returns {string}
 */
function commitOverviewPreview(c, prepared, live, overviewRender) {
  if (!prepared.overview || !(overviewRender || (!prepared.secondary && !secondaryBucket(c).secondary))) return 'ok';
  if (!overviewCommitValid(
    {
      tab: overviewRender?.after.tab ?? prepared.tab,
      epoch: overviewRender?.after.epoch ?? prepared.epoch,
      rev: overviewRender?.after.rev ?? prepared.rev,
    },
    { tab: live.tab, epoch: live.epoch, rev: live.rev },
  )) return 'stale';
  try {
    paintOverviewPreview(secondaryCanvasAdapter(c, prepared.overview.groups, {
      nativeInclusiveLines: packIdOf(c) === 1 && (live.tab === 1 || live.tab === 2),
      nativeAlphaRects: packIdOf(c) === 1,
    }), prepared.overview.preview);
    // KeywordMenu_drawBg 0x4cdc4..0x4cdd0 consumes a raw category once.
    if (packIdOf(c) === 1 && prepared.overview.preview.renderState) {
      const rendered = prepared.overview.preview.renderState;
      const bucket = secondaryBucket(c);
      bucket.overviewPresentation = captureKeywordLeafForOverview(bucket.overviewPresentation, rendered);
      const menu = nativeMenuOf(c);
      menu.keywordEnabledSlots = rendered.enabledSlots;
      menu.keywordCategory = rendered.category;
    }
  } catch (error) {
    notifyLane(c, `수첩 미리보기 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return 'failed';
  }
  return 'ok';
}

/**
 * @param {any} c
 * @param {any} acquire
 * @returns {boolean}
 */
function commitAcquireOverlay(c, acquire) {
  if (!acquire) return true;
  const bucket = acquireBucket(c);
  if (acquire.gen !== bucket.menuAcquireGen) return false;
  if (bucket.menuAcquireQueue.length === 0 || bucket.menuAcquireQueue[0].itemId !== acquire.item) return false;
  paintAcquireSurface(c.renderer, acquire.model, acquire.assets, acquisitionFramePhase(stateOf(c).screen.gameFrame));
  return true;
}

/**
 * @param {any} c
 * @param {any} secondaryPre
 * @returns {any}
 */
function commitSecondaryPrepared(c, secondaryPre) {
  if (!secondaryPre || secondaryPre.status !== 'ready') return { status: 'ok', secondaryPoint: null };
  if (!secondaryBucket(c).secondary || secondaryBucket(c).secondary.owner !== secondaryPre.live || !secondaryPre.live.isLive()) {
    return { status: 'stale' };
  }
  let plan = null;
  let secondaryPoint = null;
  try {
    secondaryPoint = secondaryRenderPoint(c);
    plan = buildSecondaryPlan(c, secondaryPoint);
  } catch (error) {
    notifyLane(c, `보조 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
  if (!plan || !isLiveFor(plan, secondaryPre.live)) return { status: 'stale' };
  try {
    assertSecondaryArtReady(c, plan, secondaryPre.groups);
  } catch (error) {
    notifyLane(c, `보조 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
  try {
    paintPlan(secondaryCanvasAdapter(c, secondaryPre.groups, {
      nativeInclusiveLines: packIdOf(c) === 1,
      nativePens565: packIdOf(c) === 1 && plan.kind === 'help-menu',
      nativeAlphaRects: packIdOf(c) === 1,
    }), plan, secondaryPre.live);
  } catch (error) {
    notifyLane(c, `보조 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
  return { status: 'ok', secondaryPoint };
}

/**
 * @param {any} c
 * @param {any} pointMenu
 * @param {any} prepared
 * @returns {void}
 */
function commitMenuNotice(c, pointMenu, prepared) {
  const notice = pointMenu
    ? (pointMenu.notice ? describeCommonNoticeDraw({ text: pointMenu.notice, width: pointMenu.noticeWidth }) : null)
    : prepared.notice;
  if (notice) paintNoticeSurface(c.renderer, notice);
}

/**
 * @param {any} c
 * @param {any} pointMenu
 * @param {any} prepared
 * @param {any} retired
 * @returns {void}
 */
function stampMenuReceipt(c, pointMenu, prepared, retired) {
  const menu = menuBucket(c);
  menu.menuPaintIdentity = retired
    ? { epoch: -1, rev: -1, seq: menu.menuPaintIdentity.seq + 1 }
    : { epoch: pointMenu?.epoch ?? prepared.epoch, rev: pointMenu?.rev ?? prepared.rev, seq: menu.menuPaintIdentity.seq + 1 };
  c?.api?.stampMenuPaintIdentity?.();
}

/**
 * Revalidate menu commit identity immediately before visible writes.
 * @param {any} c
 * @param {any} prepared
 * @param {number} token
 * @param {any} overviewRender
 * @param {any} live
 * @returns {boolean}
 */
function commitMenuIdentityValid(c, prepared, token, overviewRender, live) {
  const expected = overviewRender?.after ?? prepared;
  if ((!live.open && !overviewRender) || live.epoch !== expected.epoch || live.rev !== expected.rev) return false;
  if (overviewRender && (overviewRender.session !== sessionOf(c) || overviewRender.request !== token)) return false;
  // Overview staleness includes the tab: an async tab move must never
  // commit the previous tab's preview under the new tab's receipt.
  if (overviewRender
    ? live.tab !== overviewRender.after.tab
    : prepared.tab !== undefined && live.tab !== prepared.tab) return false;
  const bucket = acquireBucket(c);
  if ((overviewRender ? overviewRender.acquireGen : prepared.acquireGen) !== bucket.menuAcquireGen) return false;
  const head = bucket.menuAcquireQueue.length > 0 ? bucket.menuAcquireQueue[0].itemId : null;
  if (head !== (overviewRender ? overviewRender.acquireHead : prepared.acquireHead)) return false;
  return secondaryBucket(c).secondary === (overviewRender ? overviewRender.secondary : prepared.secondary);
}

/**
 * Overview, acquisition, secondary, notice and receipt tail of a commit.
 * @param {any} c
 * @param {any} prepared
 * @param {any} base
 * @param {any} live
 * @param {any} overviewRender
 * @returns {string}
 */
function commitMenuTail(c, prepared, base, live, overviewRender) {
  const overview = commitOverviewPreview(c, prepared, live, overviewRender);
  if (overview !== 'ok') return overview;
  if (!commitAcquireOverlay(c, base.acquire ?? prepared.acquire)) return 'stale';
  const secondary = commitSecondaryPrepared(c, prepared.secondaryPre);
  if (secondary.status !== 'ok') return secondary.status;
  let secondaryPoint = secondary.secondaryPoint;
  let savedFromPoint = false;
  // QuitMenu_Render checks its point in drawBg, then draws the newly
  // installed SAVING popup in this same Render. Start this one effect
  // after the leaf paint, before composing the common notice.
  if (secondaryPoint?.result.effect?.type === 'quit-save-ack'
    || (secondaryPoint?.result.effect?.type === 'quit-action' && secondaryPoint.result.effect.index === 1)) {
    commitSecondaryRenderPoint(c, secondaryPoint);
    secondaryPoint = null;
    savedFromPoint = true;
  }
  // Common notice paints LAST above its current owner.
  const pointMenu = base.itemPointMenu ?? base.charPointMenu ?? overviewRender?.after
    ?? (savedFromPoint ? nativeMenuOf(c).snapshot() : null);
  commitMenuNotice(c, pointMenu, prepared);
  stageAcceptedOptionsTouch(secondaryPoint, c);
  // Only the complete current owner stamps a receipt.
  c.renderer.present();
  // No retiring overview, ItemMenu or CharSel picture certifies its new owner.
  const retired = Boolean((overviewRender && !overviewRender.sameOwner)
    || (base.itemPoint && !base.itemPoint.sameOwner)
    || (base.charPoint && !base.charPoint.sameOwner));
  stampMenuReceipt(c, retired ? null : pointMenu, prepared, retired);
  commitSecondaryRenderPoint(c, secondaryPoint);
  return 'painted';
}

/**
 * Synchronous composed commit of a preflighted menu frame.
 * @param {any} c
 * @param {any} prepared
 * @param {number} token
 * @param {boolean} [scheduledCursorRender]
 * @returns {string}
 */
function commitMenuComposition(c, prepared, token, scheduledCursorRender = false) {
  try {
    if (nativeTitleReturnOwnsInputLane(c)) return 'stale';
    // Revalidate immediately before the visible commit: token, opaque
    // menu epoch/revision, acquisition generation + head, secondary identity.
    if (!c?.gate?.isCurrent(token)) return 'stale';
    const live = nativeMenuOf(c).snapshot();
    const overviewRender = prepared.overviewRender;
    if (!commitMenuIdentityValid(c, prepared, token, overviewRender, live)) return 'stale';
    const base = paintMenuBase(c, prepared, token, scheduledCursorRender);
    if (base.status !== 'painted') return base.status;
    return commitMenuTail(c, prepared, base, live, overviewRender);
  } catch (error) {
    // Required-art backstop: clear diagnostic, no painted claim, no
    // receipt; the previous complete frame stands and the next menu
    // transition retries.
    notifyLane(c, `수첩 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return 'failed';
  }
}

// ---------------------------------------------------------------------------
// Positioned accessible menu layer
// ---------------------------------------------------------------------------

/**
 * @param {any} layer
 * @param {any} menuSnap
 * @returns {void}
 */
function writeMenuLayerReadback(layer, menuSnap) {
  try {
    if (menuSnap.open) {
      layer.setAttribute('data-menu-epoch', String(menuSnap.epoch));
      layer.setAttribute('data-menu-rev', String(menuSnap.rev));
    } else {
      layer.removeAttribute('data-menu-epoch');
      layer.removeAttribute('data-menu-rev');
    }
  } catch {
    /* expected: readback stamping is best-effort */
  }
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function frameErrorOwnsInert(c) {
  const doc = docOf(c);
  const el = doc?.getElementById?.('frame-error') ?? null;
  if (!el || el.hidden !== false) return false;
  return Boolean(el.querySelector?.('[data-frame-error-retry]'));
}

/**
 * @param {any} c
 * @param {any} menuSnap
 * @returns {boolean}
 */
function pack1MenuOpen(c, menuSnap) {
  // Approved ROP1-B165 (S10-03): the shared notebook mount keeps the APK's
  // leaf tab strip outside Pack 1; Pack 1 uses its ordinary overview zones.
  return sessionOf(c)?.gamePack?.id === 1 && menuSnap.open === true;
}

/**
 * @param {any} c
 * @param {any} menuSnap
 * @param {boolean} secondaryHolds
 * @returns {any}
 */
function menuLayerMountFlags(c, menuSnap, secondaryHolds) {
  const open = pack1MenuOpen(c, menuSnap);
  const transferOpen = menuBucket(c).transferDraft !== null;
  return {
    mountedOverview: open && !menuSnap.leaf && !secondaryHolds,
    mountedItemMenu: open && menuSnap.tab === 0 && menuSnap.leaf && !secondaryHolds && !transferOpen,
    mountedCharSel: open && menuSnap.tab === 0 && menuSnap.leaf && !secondaryHolds && transferOpen,
    mountedTransfer: menuBucket(c).transferDraft,
  };
}

/**
 * @param {any} c
 * @param {any} menuSnap
 * @returns {any}
 */
function menuLayerFlags(c, menuSnap) {
  // A live secondary leaf owns the visible affordances: the overview
  // layer hides while it is open (identity readback above is kept) —
  // EXCEPT while a common notice owns input.
  const secondaryHolds = secondaryBucket(c).secondary !== null;
  const noticeHolds = menuSnap.open && menuSnap.notice != null;
  const mountedSecondary = secondaryBucket(c).secondary;
  const pack1 = packIdOf(c) === 1;
  const mounted = menuLayerMountFlags(c, menuSnap, secondaryHolds);
  return {
    secondaryHolds,
    noticeHolds,
    mountedSession: sessionOf(c),
    mountedRequest: requestOf(c),
    mountedEpoch: menuSnap.epoch,
    mountedSecondary,
    pack1MenuHost: pack1,
    coveredBySecondary: Boolean(pack1 && menuSnap.open && secondaryHolds && !noticeHolds),
    coveredByAcquisition: pack1 && menuSnap.open && acquireBucket(c).menuAcquireQueue.length > 0,
    errorOwnsLayerInert: frameErrorOwnsInert(c),
    ...mounted,
    mountedQuitNotice: Boolean(pack1MenuOpen(c, menuSnap)
      && secondaryHolds && mountedSecondary?.kind === 'quit' && noticeHolds),
  };
}

/**
 * @param {any} c
 * @param {any} flags
 * @param {any} point
 * @returns {boolean}
 */
function queueMountedOverviewPoint(c, flags, point) {
  const menu = nativeMenuOf(c);
  if (flags.mountedSession !== sessionOf(c) || flags.mountedRequest !== requestOf(c)
    || menu.snapshot().epoch !== flags.mountedEpoch || !overviewMenuOwnsPoint(c)) return true;
  return queueOverviewMenuPoint(c, point);
}

/**
 * @param {any} c
 * @param {any} flags
 * @param {any} point
 * @returns {boolean}
 */
function queueMountedItemPoint(c, flags, point) {
  // A detached control from another owner never queues into this menu.
  const menu = nativeMenuOf(c);
  if (flags.mountedSession !== sessionOf(c) || flags.mountedRequest !== requestOf(c)
    || menu.snapshot().epoch !== flags.mountedEpoch || !itemMenuOwnsPoint(c)) return true;
  return queueItemMenuPoint(c, point);
}

/**
 * @param {any} c
 * @param {any} flags
 * @param {any} point
 * @returns {boolean}
 */
function queueMountedCharSelPoint(c, flags, point) {
  const menu = nativeMenuOf(c);
  if (flags.mountedSession !== sessionOf(c) || flags.mountedRequest !== requestOf(c)
    || menu.snapshot().epoch !== flags.mountedEpoch || flags.mountedTransfer !== menuBucket(c).transferDraft
    || !charSelOwnsPoint(c)) return true;
  return queueCharSelPoint(c, point);
}

/**
 * @param {any} c
 * @param {any} flags
 * @param {any} point
 * @returns {boolean}
 */
function queueMountedQuitPoint(c, flags, point) {
  const menu = nativeMenuOf(c);
  if (flags.mountedSession !== sessionOf(c) || flags.mountedRequest !== requestOf(c)
    || flags.mountedSecondary !== secondaryBucket(c).secondary
    || !secondaryBucket(c).secondary?.owner?.isLive() || menu.snapshot().epoch !== flags.mountedEpoch) return true;
  secondaryTouchAt(c, point.x, point.y);
  return true;
}

/**
 * @param {any} c
 * @param {any} flags
 * @param {any} point
 * @returns {boolean}
 */
function queueMountedMenuPoint(c, flags, point) {
  if (flags.mountedOverview) return queueMountedOverviewPoint(c, flags, point);
  if (flags.mountedItemMenu) return queueMountedItemPoint(c, flags, point);
  if (flags.mountedCharSel) return queueMountedCharSelPoint(c, flags, point);
  if (flags.mountedQuitNotice) return queueMountedQuitPoint(c, flags, point);
  return false;
}

/**
 * @param {any} c
 * @param {any} flags
 * @returns {boolean}
 */
function ackModalTouch(c, flags) {
  // Approved ROP1-B128 (S11-01, round 14, narrowed round 27 S11-V01 round 3): this detached-control fallback only closes the combine instruction; the queued canvas tap continues to tab/other-cell routing.
  if (acquireBucket(c).menuAcquireQueue.length > 0) {
    c?.api?.ackMenuAcquire?.();
    return true;
  }
  const kind = nativeMenuOf(c).snapshot().noticeKind;
  if (kind == null) return false;
  if (kind === 'save-saving') return true; // consume; saving never acknowledges
  if (kind !== 'save-done' && kind !== 'general' && kind !== 'combine-instruction') return false;
  if (flags.mountedQuitNotice) {
    if (flags.mountedSecondary && flags.mountedSecondary.owner?.isLive()) secondaryTouchAt(c, 120, 200);
    return true;
  }
  handleMenuEffect(c, nativeMenuOf(c).confirm());
  return true;
}

/**
 * @param {any} rect
 * @returns {{ x: number, y: number }}
 */
function zoneCenter(rect) {
  return { x: rect.x + Math.floor(rect.w / 2), y: rect.y + Math.floor(rect.h / 2) };
}

/**
 * @param {any} c
 * @param {any} menuSnap
 * @param {any} flags
 * @returns {any}
 */
function buildMenuLayerHandlers(c, menuSnap, flags) {
  return {
    // Approved ROP1-B165 (S10-03): the shared notebook mount keeps the APK's
    // leaf tab strip outside Pack 1; Pack 1 uses its ordinary overview zones.
    pack1: () => packIdOf(c) === 1,
    ...(flags.coveredBySecondary
      ? { covered: true, autoFocus: false }
      : (flags.coveredByAcquisition || (flags.pack1MenuHost && flags.errorOwnsLayerInert)
        ? { autoFocus: false }
        : {})),
    // GMenuFrame/ItemMenu/CharSel install ElementPointXY (0x3af98/0x4b398/0x2fb4c):
    // latch on press, then consume once in the scheduled menu Render.
    onPointDown: flags.mountedOverview || flags.mountedItemMenu || flags.mountedCharSel || flags.mountedQuitNotice
      ? /** @param {any} point @returns {any} */ (point) => queueMountedMenuPoint(c, flags, point)
      : undefined,
    pressOnPointerDown: flags.mountedOverview || flags.mountedCharSel || flags.mountedQuitNotice,
    pointForEvent: flags.mountedOverview || flags.mountedItemMenu || flags.mountedCharSel || flags.mountedQuitNotice
      ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
    // Keyboard/assistive button activation delivers a key to the current
    // owner; it must not manufacture a touch point from the DOM row.
    onKey: /** @param {any} action @returns {any} */ (action) => {
      if (flags.mountedSession !== sessionOf(c) || flags.mountedRequest !== requestOf(c)
        || flags.mountedSecondary !== secondaryBucket(c).secondary
        || menuSnap.epoch !== nativeMenuOf(c).snapshot().epoch
        || (flags.mountedCharSel && flags.mountedTransfer !== menuBucket(c).transferDraft)) return;
      if (action === 'up' || action === 'down') {
        nativeMenuOf(c).move(action);
        stateOf(c).chrome.lastPanelSig = null;
        syncChromeLane(c);
        requestMenuPaintLane(c, requestOf(c));
      } else if (action === 'confirm') handleMenuEffect(c, nativeMenuOf(c).confirm());
      else if (action === 'cancel') handleMenuEffect(c, nativeMenuOf(c).cancel());
    },
    // Preserve native inclusive first-match priority instead of replacing
    // a physical boundary click with the receiving DOM button's center.
    onPoint: flags.mountedSession?.gamePack?.id === 1 ? /** @param {any} point @returns {any} */ (point) => {
      if (flags.mountedSession !== sessionOf(c) || flags.mountedRequest !== requestOf(c)
        || flags.mountedSecondary !== secondaryBucket(c).secondary
        || menuSnap.epoch !== nativeMenuOf(c).snapshot().epoch) return true;
      if (queueMountedMenuPoint(c, flags, point)) return true;
      if (flags.coveredBySecondary || (secondaryBucket(c).secondary !== null && nativeMenuOf(c).snapshot().notice == null)) return true;
      handleNativeMenuPointer(c, point);
      return true;
    } : undefined,
    isTransfer: () => menuBucket(c).transferDraft !== null,
    listSlots: () => menuListSlots(c),
    listRecipients: () => menuRecipients(c),
    transferDisabled: () => menuTransferDisabled(c),
    onTab: /** @param {any} tab @returns {any} */ (tab) => {
      if (flags.coveredBySecondary && nativeMenuOf(c).snapshot().notice == null) return;
      const overviewZone = NATIVE_MENU.overviewTabTouch;
      if (queueMountedMenuPoint(c, flags, zoneCenter({ ...overviewZone, y: overviewZone.y0 + overviewZone.step * tab }))) return;
      // Approved ROP1-B209 (S05-T01): the mounted leaf strip uses the same
      // grown Keywords/Options geometry as the canvas hit test.
      const leafPack1 = packIdOf(c) === 1;
      const point = zoneCenter(leafPack1 && tab === 2 ? { x: 13, y: 138, w: 15, h: 16 }
        : leafPack1 && tab === 3 ? { x: 12, y: 161, w: 16, h: 15 }
          : { x: 13, y: 95 + 22 * tab, w: 15, h: 15 });
      if (queueMountedMenuPoint(c, flags, point)) return;
      if (!ackModalTouch(c, flags)) handleMenuEffect(c, nativeMenuOf(c).touchTab(tab));
    },
    onConfirm: () => {
      if (flags.coveredBySecondary && nativeMenuOf(c).snapshot().notice == null) return;
      // Approved ROP1-B216 (S05-T09): Pack 1 uses the preview composite
      // target; packs 2-6 keep the native 130x130 note rectangle.
      const overviewZone = packIdOf(c) === 1
        ? (NATIVE_MENU.overviewContentRects?.[menuSnap.tab] ?? NATIVE_MENU.overviewContent)
        : NATIVE_MENU.overviewContent;
      if (queueMountedMenuPoint(c, flags, zoneCenter(overviewZone))) return;
      if (!ackModalTouch(c, flags)) handleMenuEffect(c, nativeMenuOf(c).confirm());
    },
    // DOM cancel mirrors the canvas cancel zone under the modal: the
    // native forced OK acknowledges it (never a second owner action).
    // Under a combine instruction the same click then cancels the merge.
    onCancel: () => {
      if (queueMountedMenuPoint(c, flags, zoneCenter(NATIVE_MENU.cancelTouch))) return;
      const point = zoneCenter(NATIVE_MENU.cancelTouch);
      if (queueMountedMenuPoint(c, flags, point)) return;
      if (acquireBucket(c).menuAcquireQueue.length > 0) {
        c?.api?.ackMenuAcquire?.();
        return;
      }
      const kind = nativeMenuOf(c).snapshot().noticeKind;
      if (kind == null) {
        handleMenuEffect(c, nativeMenuOf(c).cancel());
        return;
      }
      if (kind === 'save-saving') return;
      handleMenuEffect(c, nativeMenuOf(c).confirm());
    },
    // Genuine topmost notice control: acknowledges only while a
    // notice is pending; a stale detached click after the notice
    // cleared stays inert instead of confirming the new selection.
    onNoticeOk: () => {
      if (acquireBucket(c).menuAcquireQueue.length === 0 && nativeMenuOf(c).snapshot().notice != null) {
        const frame = commonNoticeFrame(nativeMenuOf(c).snapshot().noticeWidth);
        if (queueMountedMenuPoint(c, flags, zoneCenter(frame))) return;
        handleMenuEffect(c, nativeMenuOf(c).confirm());
      }
    },
    onSlot: /** @param {any} slot @returns {any} */ (slot) => {
      if (queueMountedMenuPoint(c, flags, zoneCenter({ ...slotPos(slot), w: NATIVE_MENU.bag.touch, h: NATIVE_MENU.bag.touch }))) return;
      if (!ackModalTouch(c, flags)) handleMenuEffect(c, nativeMenuOf(c).touchSlot(slot));
    },
    onPopup: /** @param {any} index @returns {any} */ (index) => {
      if (queueMountedMenuPoint(c, flags, zoneCenter(NATIVE_MENU.popupLabels[index].rect))) return;
      if (!ackModalTouch(c, flags)) handleMenuEffect(c, nativeMenuOf(c).touchPopup(index));
    },
    onTransferRow: /** @param {any} abs @param {any} logicalPoint @returns {any} */ (abs, logicalPoint) => {
      // The mounted row and scrollbar supply their own positioned zones.
      // Deriving a row from abs would turn a scrollbar into a row-confirm.
      if (logicalPoint && queueMountedMenuPoint(c, flags, logicalPoint)) return;
      if (!ackModalTouch(c, flags)) handleMenuEffect(c, nativeMenuOf(c).touchTransfer(abs));
    },
  };
}

/**
 * @param {any} c
 * @returns {Array<any>}
 */
function menuListSlots(c) {
  try {
    const snap = lastSnapOf(c);
    if (!snap || !catalogsOf(c)) return [];
    return listInventory(snap, catalogsOf(c)).map(entry => ({ slot: entry.slot, type: entry.type, name: entry.name }));
  } catch {
    /* expected: a halted snapshot rejects inventory reads */
    return [];
  }
}

/**
 * @param {any} c
 * @param {any} layer
 * @param {any} flags
 * @returns {void}
 */
function applyMenuLayerCoverage(c, layer, flags) {
  // The mount manages hidden itself; a live secondary leaf owns the
  // visible affordances, so the overview layer hides beneath it —
  // unless a common notice is pending, whose OK must stay available.
  if (flags.secondaryHolds && !flags.noticeHolds) {
    try {
      layer.hidden = true;
      if (flags.coveredBySecondary) {
        coveredInertStore().add(layer);
        layer.inert = true;
      }
    } catch {
      /* expected: coverage is best-effort */
    }
    return;
  }
  if (coveredInertStore().delete(layer) && !flags.errorOwnsLayerInert) {
    try {
      if (layer.inert) layer.inert = false;
    } catch {
      /* expected: coverage is best-effort */
    }
  }
}

/**
 * WeakSet of layers made inert by a covering secondary leaf.
 * @returns {WeakSet<any>}
 */
function coveredInertStore() {
  if (!(/** @type {any} */ (syncNativeMenuLayer)).coveredInert) (/** @type {any} */ (syncNativeMenuLayer)).coveredInert = new WeakSet();
  return (/** @type {any} */ (syncNativeMenuLayer)).coveredInert;
}

/** Sync the positioned accessible layer over the rendered affordances.
 * @param {any} c
 * @returns {void}
 */
function syncNativeMenuLayer(c) {
  const layer = c?.api?.ensureNativeMenuLayer?.();
  if (!layer) return;
  const doc = docOf(c);
  if (!doc) return;
  const menuSnap = nativeMenuOf(c).snapshot();
  writeMenuLayerReadback(layer, menuSnap);
  const flags = menuLayerFlags(c, menuSnap);
  const handlers = buildMenuLayerHandlers(c, menuSnap, flags);
  if (flags.pack1MenuHost && layer.inert && !flags.coveredByAcquisition && !flags.coveredBySecondary
    && !flags.errorOwnsLayerInert) {
    c?.api?.syncFrameErrorOwnership?.();
  }
  try {
    const noticeFrame = menuSnap.open && menuSnap.notice != null
      ? { ...commonNoticeFrame(menuSnap.noticeWidth) } : null;
    mountNativeMenuLayer(doc, layer, menuSnap.open ? {
      ...menuSnap,
      transferDisabled: menuTransferDisabled(c),
      noticeFrame,
    } : menuSnap, lastSnapOf(c), catalogsOf(c), handlers);
  } catch (error) {
    notifyLane(c, `수첩 메뉴를 표시할 수 없습니다: ${(/** @type {any} */ (error)).message}`);
  }
  applyMenuLayerCoverage(c, layer, flags);
  // A visible recovery error owns its hit areas above this layer.
  c?.api?.syncFrameErrorOwnership?.();
}

// ---------------------------------------------------------------------------
// Lane installer
// ---------------------------------------------------------------------------

/**
 * Bind every secondary-menu/notebook seam onto `c.api`.
 * @param {any} c
 * @returns {any}
 */
export function installRop1MenusSecondaryLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) c.state = createRop1HostState({ dom: c.dom, patchPolicy: c.patchPolicy ?? c.policy ?? null });
  if (!c.dom) c.dom = c.state.dom;
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  MENU_LANES.set(c, c);
  registerRop1LaneApi(c, {
    openSecondary: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (openSecondary))(c, ...args),
    closeSecondary: () => closeSecondary(c),
    focusTitleSelection: () => focusTitleSelection(c),
    syncSecondaryLayer: () => syncSecondaryLayer(c),
    secondaryKey: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (secondaryKey))(c, ...args),
    secondaryKeyCode,
    secondaryTouchAt: /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y),
    secondaryHelpTopic: /** @param {any} delta @returns {any} */ (delta) => secondaryHelpTopic(c, delta),
    secondaryHelpPage: /** @param {any} delta @returns {any} */ (delta) => secondaryHelpPage(c, delta),
    secondaryCancel: () => secondaryCancel(c),
    secondaryTabIconTo: /** @param {any} tab @returns {any} */ (tab) => secondaryTabIconTo(c, tab),
    runSecondaryEffect: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (runSecondaryEffect))(c, ...args),
    openCharacterDetail: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (openCharacterDetail))(c, ...args),
    openKeywordDetail: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (openKeywordDetail))(c, ...args),
    closeSecondaryDetail: () => closeSecondaryDetail(c),
    rebuildKeywordCategory: /** @param {any} category @returns {any} */ (category) => rebuildKeywordCategory(c, category),
    secondaryOptionsCommit: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (secondaryOptionsCommit))(c, ...args),
    secondaryQuitAction: /** @param {any} index @returns {any} */ (index) => secondaryQuitAction(c, index),
    secondaryCloseReason: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (secondaryCloseReason))(c, ...args),
    secondaryRenderPoint: () => secondaryRenderPoint(c),
    commitSecondaryRenderPoint: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (commitSecondaryRenderPoint))(c, ...args),
    buildSecondaryPlan: /** @param {any} point @returns {any} */ (point) => buildSecondaryPlan(c, point),
    stageAcceptedOptionsTouch: /** @param {any} point @returns {any} */ (point) => stageAcceptedOptionsTouch(point, c),
    prepareSecondaryOverlay: () => prepareSecondaryOverlay(c),
    commitSecondaryOverlay: /** @param {any} prepared @returns {any} */ (prepared) => commitSecondaryOverlay(c, prepared),
    paintSecondaryOverlay: () => paintSecondaryOverlay(c),
    secondarySignature: () => secondarySignatureOf(secondaryBucket(c).secondary),
    menuUiText: /** @param {any} id @param {any} fallback @returns {any} */ (id, fallback) => menuUiText(c, id, fallback),
    resolveSecondaryReturn,
    resetOverviewPresentation: () => resetOverviewPresentation(c),
    overviewPresentationOnKeyboardTabChange: /** @param {any} oldTab @returns {any} */ (oldTab) => overviewPresentationOnKeyboardTabChange(c, oldTab),
    toggleMinimap: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (toggleMinimap))(c, ...args),
    minimapToggleDecision,
    tapUsesItem,
    runAction: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (runAction))(c, ...args),
    takeOwnedAction: /** @param {any} entry @returns {any} */ (entry) => takeOwnedAction(c, entry),
    openNativeMenu: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (openNativeMenu))(c, ...args),
    commitNativeMenuOpen: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (commitNativeMenuOpen))(c, ...args),
    openReferenceShortcut: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (openReferenceShortcut))(c, ...args),
    closeNativeMenu: () => closeNativeMenu(c),
    closeNativeMenuSilent: () => closeNativeMenuSilent(c),
    clearMenuDrafts: () => clearMenuDrafts(c),
    setMenuAcquireQueue: /** @param {any} entries @returns {any} */ (entries) => setMenuAcquireQueue(c, entries),
    requestMenuPaint: /** @param {any} token @returns {any} */ (token) => requestMenuPaint(c, token),
    applyMenuUseSlot: /** @param {any} slot @returns {any} */ (slot) => applyMenuUseSlot(c, slot),
    runItemMenuEffectAction: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (runItemMenuEffectAction))(c, ...args),
    runCharSelTransferAction: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (runCharSelTransferAction))(c, ...args),
    handleMenuEffect: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (handleMenuEffect))(c, ...args),
    preflightMenuComposition: /** @param {any} token @param {any} menuSnap @returns {any} */ (token, menuSnap) => preflightMenuComposition(c, token, menuSnap),
    commitMenuComposition: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (commitMenuComposition))(c, ...args),
    syncNativeMenuLayer: () => syncNativeMenuLayer(c),
    overviewMenuOwnsPoint: () => overviewMenuOwnsPoint(c),
    itemMenuOwnsPoint: () => itemMenuOwnsPoint(c),
    charSelOwnsPoint: () => charSelOwnsPoint(c),
    queueOverviewMenuPoint: /** @param {any} point @returns {any} */ (point) => queueOverviewMenuPoint(c, point),
    queueItemMenuPoint: /** @param {any} point @returns {any} */ (point) => queueItemMenuPoint(c, point),
    queueCharSelPoint: /** @param {any} point @returns {any} */ (point) => queueCharSelPoint(c, point),
    overviewPointPaintTab: /** @param {any} menu @param {any} point @returns {any} */ (menu, point) => overviewPointPaintTab(c, menu, point),
    currentOverviewPreview: /** @param {any} tab @param {any} snap @returns {any} */ (tab, snap) => currentOverviewPreview(c, tab, snap),
    beginOverviewMenuRender: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (beginOverviewMenuRender))(c, ...args),
    ackFocusedItemNoticeEnter: /** @param {any} event @returns {any} */ (event) => ackFocusedItemNoticeEnter(c, event),
    ackFocusedCombineInstructionEnter: /** @param {any} event @returns {any} */ (event) => ackFocusedCombineInstructionEnter(c, event),
    itemMenuRenderPoint: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (itemMenuRenderPoint))(c, ...args),
    charSelRenderPoint: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (charSelRenderPoint))(c, ...args),
    itemMenuAcquireAfterPoint: /** @param {any} prepared @returns {any} */ (prepared) => itemMenuAcquireAfterPoint(c, prepared),
    handleNativeMenuPointer: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (handleNativeMenuPointer))(c, ...args),
    loadMenuImagesBounded,
    composeMenuFrame,
    lanePolicy: () => lanePolicyOf(c),
  });
  return c.api;
}
