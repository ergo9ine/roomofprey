// @ts-check
/**
 * Pack-1 (`검은방`) minimap-hud lane — lane accessors and host-context seams.
 *
 * Extracted from `../minimap-hud.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { rop1PatchEnabled, rop1WallNow } from '../state.js';

/**
 * @param {any} c
 * @returns {any}
 */
export function laneState(c) {
  return c?.state ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function laneSession(c) {
  return laneState(c)?.session?.session ?? null;
}

/**
 * @param {any} c
 * @returns {number}
 */
export function laneRequest(c) {
  const token = laneState(c)?.session?.request;
  return Number.isInteger(token) ? token : 0;
}

/**
 * @param {any} c
 * @returns {string}
 */
export function laneScreen(c) {
  return String(laneState(c)?.screen?.screen ?? 'loading');
}

/**
 * @param {any} session
 * @returns {number}
 */
export function lanePackIdOfSession(session) {
  const id = session?.gamePack?.id;
  return Number.isInteger(id) ? id : 1;
}

/**
 * Active Pack id in host order: the boot pack, the live session, then Pack 1.
 * @param {any} c
 * @returns {number}
 */
export function lanePackId(c) {
  const pack = c?.runtime?.gamePack ?? c?.ports?.gamePack ?? null;
  if (Number.isInteger(pack?.id)) return pack.id;
  const live = laneSession(c);
  if (live) return lanePackIdOfSession(live);
  return 1;
}

/**
 * Resolve a lane function by API name.
 * @param {any} c
 * @param {string} name
 * @returns {((...args: any[]) => any) | null}
 */
export function laneApi(c, name) {
  const budget = [c?.api?.[name], c?.ports?.[name], c?.runtime?.[name], c?.[name]];
  for (const entry of budget) {
    if (typeof entry === 'function') return entry;
  }
  return null;
}

/**
 * Call an optional sibling-lane function; missing lanes stay inert.
 * @param {any} c
 * @param {string} name
 * @param {...any} args
 * @returns {any}
 */
export function callLane(c, name, ...args) {
  const fn = laneApi(c, name);
  if (!fn) return undefined;
  try {
    return fn(...args);
  } catch {
    /* expected: a detached lane seam may reject before its owner mounts */
    return undefined;
  }
}

/**
 * Resolve a shared owner handle without invoking callable frame-loop owners.
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
export function ownerHandle(c, name) {
  const entry = c?.api?.[name] ?? c?.ports?.[name] ?? c?.runtime?.[name] ?? c?.[name] ?? null;
  return entry ?? null;
}

/**
 * Resolve an owner that may be exposed as a getter function on the API.
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
export function ownerCallable(c, name) {
  const entry = ownerHandle(c, name);
  if (typeof entry !== 'function') return entry;
  try {
    return entry();
  } catch {
    /* expected: a detached owner accessor may reject before mount */
    return null;
  }
}

/**
 * @param {any} c
 * @returns {any}
 */
export function nativeMenuOf(c) {
  return ownerCallable(c, 'nativeMenu');
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function nativeMenuOpen(c) {
  const menu = nativeMenuOf(c);
  if (menu && typeof menu.isOpen === 'function') return menu.isOpen() === true;
  return callLane(c, 'nativeMenuIsOpen') === true;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function paintOwnerOf(c) {
  return ownerCallable(c, 'paintOwner');
}

/**
 * @param {any} c
 * @returns {any}
 */
export function rendererOf(c) {
  return ownerCallable(c, 'renderer');
}

/**
 * @param {any} c
 * @returns {any}
 */
export function minimapControllerOf(c) {
  const direct = c?.api?.minimapController ?? c?.ports?.minimapController ?? null;
  if (direct && typeof direct === 'object') return direct;
  if (typeof direct === 'function') {
    try {
      return direct();
    } catch {
      /* expected: a detached controller accessor may reject before mount */
      return null;
    }
  }
  return null;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function minimapIsOpen(c) {
  return minimapControllerOf(c)?.isOpen?.() === true;
}

/**
 * @param {any} c
 * @param {string} text
 * @returns {void}
 */
export function notifyLane(c, text) {
  callLane(c, 'notify', text);
}

/**
 * @param {any} c
 * @returns {void}
 */
export function syncChromeLane(c) {
  callLane(c, 'syncChrome');
}

/**
 * @param {any} c
 * @returns {void}
 */
export function resetPanelSig(c) {
  const chrome = laneState(c)?.chrome;
  if (chrome) chrome.lastPanelSig = null;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function unlockAudioLane(c) {
  callLane(c, 'unlockAudio');
}

/**
 * Monotonic touch clock (`MC_knlCurrentTime` host mirror).
 * @param {any} c
 * @returns {number}
 */
export function laneTouchClock(c) {
  const clock = callLane(c, 'gameTouchClock');
  if (typeof clock === 'number' && Number.isFinite(clock)) return clock;
  return rop1WallNow(c);
}

/**
 * Accepted direction stamp / hold clock. ROP1-B123 keeps the monotonic clock;
 * strict-original reads the native ftime wall clock instead.
 * @param {any} c
 * @returns {() => number}
 */
export function directionClockProvider(c) {
  if (rop1PatchEnabled(c, 'ROP1-B123')) {
    return () => Math.trunc(laneTouchClock(c));
  }
  return () => rop1WallNow(c);
}

/**
 * @param {any} keyEvent
 * @returns {{ code?: string, keyChar?: string } | null}
 */
export function keyIdentityOf(keyEvent) {
  if (!keyEvent || typeof keyEvent !== 'object') return null;
  return { code: keyEvent.code, keyChar: keyEvent.key };
}

/**
 * S05-V01: the key-down stores the physical identity its key-up carries.
 * @param {any} keyEvent
 * @returns {{ code?: string, keyChar?: string }}
 */
export function queueKeyIdentityOf(keyEvent) {
  const identity = {};
  if (!keyEvent || typeof keyEvent !== 'object') return identity;
  if (typeof keyEvent.code === 'string' && keyEvent.code !== '') identity.code = keyEvent.code;
  if (typeof keyEvent.key === 'string' && keyEvent.key !== '' && keyEvent.key !== 'Unidentified') {
    identity.keyChar = keyEvent.key;
  }
  return identity;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function domOf(c) {
  return c?.dom ?? laneState(c)?.dom ?? {};
}

/**
 * @param {any} c
 * @returns {any}
 */
export function docOf(c) {
  const dom = domOf(c);
  const node = dom?.canvas ?? dom?.frameWrap ?? dom?.status ?? null;
  const owner = node && typeof node === 'object' ? node.ownerDocument : null;
  if (owner) return owner;
  try {
    return typeof document !== 'undefined' ? document : null;
  } catch {
    /* expected: headless harnesses have no global document */
    return null;
  }
}

/**
 * @param {any} c
 * @param {string} key
 * @param {string} id
 * @returns {any}
 */
export function elementOf(c, key, id) {
  const dom = domOf(c);
  const direct = dom ? dom[key] : null;
  if (direct) return direct;
  const doc = docOf(c);
  if (!doc || typeof doc.getElementById !== 'function') return null;
  return doc.getElementById(id);
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function quickSaveOwnsInputLane(c) {
  return callLane(c, 'quickSaveOwnsInput') === true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function terminalOwnsInput(c) {
  return Boolean(callLane(c, 'terminalOwnsCanvas') || callLane(c, 'hasTypedTerminalPending'));
}

// ---------------------------------------------------------------------------
// Minimap controller (native MiniMap_OnMsgMiniMap 0x3da00)
// ---------------------------------------------------------------------------
