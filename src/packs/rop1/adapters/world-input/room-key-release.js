// @ts-check
/**
 * Pack-1 (`검은방`) world-input lane — room key-release translation for held native keys.
 *
 * Extracted from `../world-input.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { isRoomIdle } from '../../application/player-actions.js';
import { rop1FirePatch, rop1PatchEnabled } from '../state.js';
import {
  screenOf,
  sessionOf,
  minigameOf,
  lanePackId,
  nativeMenuIsOpen,
  nativeMenuSnapshot,
  minimapIsOpen,
  quickSaveOwnsInput,
  pack1InputLive,
  releaseClock,
  clearPendingReservations,
  KEY_RELEASE_CANDIDATES,
  RELEASED_DIRECTION_BY_RAW_KEY,
  KEY_KIND_NATIVE_KEY,
  RELEASE_ACTION_NATIVE_KEY,
  CODE_RELEASE_CANDIDATES,
  RELEASED_DIRECTION_BY_ACTION,
  DIGIT_RELEASE_KEY,
} from './shared.js';

/**
 * @param {any} input
 * @returns {number | null}
 */
export function heldRawForRoomRelease(input) {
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
export function digitReleaseCandidates(digit) {
  const plain = DIGIT_RELEASE_KEY[digit];
  if (plain === undefined) return [];
  if (digit === '8') return [plain, 42];
  if (digit === '3') return [plain, 35];
  return [plain];
}

/** @param {string} key @returns {number[]} */
export function keyReleaseCandidates(key) {
  if (/^[0-9]$/.test(key)) return digitReleaseCandidates(key);
  return KEY_RELEASE_CANDIDATES[key] ?? [];
}

/**
 * Every native code the physical key of this key-up can have stored.
 * @param {string} key
 * @param {string} code
 * @returns {number[]}
 */
export function roomReleaseCandidates(key, code) {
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
export function nativeKeyForRoomRelease(c, ev) {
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
export function rawKeyForRoomRelease(c, action, event) {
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
export function releasedDirectionFor(action, rawKey) {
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
export function releaseDirectionDuringWait(c, action, rawKey) {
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
export function roomReleaseContext(c) {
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
export function releaseIdleRoomKey(c, live, rawKey) {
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
export function releaseNativeRoomKey(c, action, event = null) {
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
