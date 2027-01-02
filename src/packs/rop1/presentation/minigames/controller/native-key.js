// @ts-check
/** Native key normalization and latch helpers for the minigame controller. */
import {
  digitOf,
  isAltChordHashStar,
  isEditableTarget,
  isGuardedKeyEvent,
  minigameKeyAction,
} from '../../../domain/minigames/input.js';

/** Normalize a KeyboardEvent into the native MiniGame key vocabulary. @param {any} event @returns {any} */
export function normalizedNativeKey(event) {
  // S22-01: the native normalization boundary — and only this boundary
  // plus the raw Slate mapper — admits the Option/AltGr symbol chord.
  // The shared guard still rejects it in legacy paths. Editable targets
  // stay typing even for the admitted chord; the physical code is still
  // recorded below so key-up releases the latch afterwards.
  if (!isAltChordHashStar(event) && isGuardedKeyEvent(event)) return null;
  if (isEditableTarget(event?.target)) return null;
  const key = event.key ?? '', code = event.code ?? '';
  // Phone symbols occupy the first slot in every family, including
  // families whose KeyProc treats them as unused (0x54010..0x5402c).
  // S22-K01 rule (1): the literal '#'/'*' characters are the phone's #/*
  // keys on key-down (Shift+3/Shift+8); plain 3/8 keep their digit slots.
  // Both literal symbols resolve immediately after the guards, before
  // every physical-code alias (Escape/Enter/Space, arrows, Numpad
  // aliases), so an AltGr '#' that reports code Space or ArrowLeft
  // is still '#' (phone 35 -> MiniGame_KeyProc 0x54540 -> layer 2) and
  // an AltGr '*' that reports Escape is still '*' (phone 42 ->
  // 0x5455c -> layer 0). ToWipiKey DEX 0x3d634 keys on the delivered
  // symbol, not the physical code.
  const alias = nativeKeyAliasKey(key, code);
  if (alias !== null) return alias;
  // A physical Digit/Numpad code is its phone digit whatever NumLock says
  // (MainActivity.toWipiKey DEX 0x3d634: KEYCODE_2/4/6/8 -> 50/52/54/56;
  // MiniGame_KeyProc 0x548bc takes 0x31..0x39 as cells 0..8 before any
  // DPAD test, so NumLock-off Numpad2 = key ArrowDown, code Numpad2 is the
  // digit 2, not DPAD_DOWN).
  const digit = digitOf(event);
  // An unused phone digit still occupies the first slot until release.
  if (digit !== null) return Object.freeze({ key: digit, code: `Digit${digit}` });
  return nativeArrowKey(key, code);
}

/** @param {any} event @returns {string | null} */
export function physicalNativeKeyCode(event) {
  const code = event?.code;
  return typeof code === 'string' && code !== '' && code !== 'Unidentified' ? code : null;
}

// MainActivity.toWipiKey (DEX 0x3d634) maps Enter/DPAD_CENTER (and touch
// 0x4e124/0x4e200) to -5 and KEYCODE_5 to 53; MiniGame_KeyPressed 0x5402c
// stores that raw code without folding 53 onto -5. Match key-up by the
// recorded physical KeyboardEvent.code when present (Shift+8/Shift+3,
// NumLock or layout/IME changes alter .key between down and up) or by the
// normalized native key code.
/** @param {any} latched @param {any} released @param {any} [latchedPhysicalCode] @param {any} [releasedPhysicalCode] */
export function sameLatchedNativeKey(latched, released, latchedPhysicalCode = null, releasedPhysicalCode = null) {
  if (latchedPhysicalCode !== null && releasedPhysicalCode !== null
    && latchedPhysicalCode === releasedPhysicalCode) {
    return true;
  }
  if (!latched || !released) return false;
  return latched.key === released.key && latched.code === released.code;
}

export const sameLatchedDryerKey = sameLatchedNativeKey;

/** @param {number} id @param {any} keyEvent @param {any} snap */
export function isPopupAckAction(id, keyEvent, snap) {
  if (!keyEvent || snap?.popup === -1) return false;
  const kind = minigameKeyAction(id, keyEvent, snap)?.kind;
  return kind === 'confirm' || kind === 'cancel';
}

/** @param {number} id @param {any} keyEvent @param {any} snap */
export function hasEffectiveNativeKeyAction(id, keyEvent, snap) {
  if (!keyEvent) return false;
  if (snap?.popup !== -1) return isPopupAckAction(id, keyEvent, snap);
  const kind = minigameKeyAction(id, keyEvent, snap)?.kind;
  if (id === 0) return kind === 'move' || kind === 'confirm';
  if (id === 1) return kind === 'move' || kind === 'hold';
  if (id === 2) return kind === 'cell' || kind === 'confirm';
  if (id === 3) return kind === 'move' || kind === 'layer' || kind === 'exit';
  return kind === 'digit' || kind === 'selectDigit' || kind === 'confirm';
}

/** @param {any} normalized @param {any} [physicalCode] @param {number} [sessionId] @param {any} [now] */
export function makeQueuedNativeKeyEntry(normalized, physicalCode = null, sessionId = 0, now) {
  return {
    event: normalized,
    physicalCode,
    released: false,
    slatePressedAt: sessionId === 3 ? now() : null,
    slateKeyHeld: sessionId === 3 && minigameKeyAction(3, normalized)?.kind === 'move',
    // S13-02: MiniGame_KeyPressed 0x54020..0x5408c stamps _lMouseCTime at the key-down.
    dryerPressedAt: sessionId === 1 ? now() : null,
  };
}

/** @param {any} event */
export function isDryerOkReleaseKey(event) {
  const k = event?.key;
  return k === '5' || k === 'Enter' || k === ' ' || k === 'Spacebar'
    || event?.code === 'Digit5' || event?.code === 'Numpad5';
}

/** @param {any} touchRelease @param {any} nativeDryerInput @param {any} nativeKeyRender */
export function isHiddenNativeKeyUpDrop(touchRelease, nativeDryerInput, nativeKeyRender) {
  return !touchRelease && (nativeDryerInput || nativeKeyRender)
    && globalThis.document?.hidden === true;
}

/** @param {any} released @param {any} releasedPhysicalCode @param {any} activePhysicalCode */
export function isUnmappedNativeKeyUpDrop(released, releasedPhysicalCode, activePhysicalCode) {
  const matchesActivePhysical = activePhysicalCode !== null
    && activePhysicalCode === releasedPhysicalCode;
  return released === null && !matchesActivePhysical;
}

/** @param {string} key @param {string} code @returns {any} */
export function nativeKeyAliasKey(key, code) {
  if (key === '*') return Object.freeze({ key: '*', code: 'NumpadMultiply' });
  if (key === '#') return Object.freeze({ key: '#', code: 'NumpadSubtract' });
  if (key === 'Escape' || code === 'Escape') return Object.freeze({ key: 'Escape', code: 'Escape' });
  if (key === 'Enter' || key === ' ' || key === 'Spacebar' || code === 'Enter' || code === 'Space') {
    return Object.freeze({ key: 'Enter', code: 'Enter' });
  }
  if (code === 'NumpadMultiply') return Object.freeze({ key: '*', code: 'NumpadMultiply' });
  if (code === 'NumpadSubtract') return Object.freeze({ key: '#', code: 'NumpadSubtract' });
  return null;
}

/** @param {string} key @param {string} code @returns {any} */
export function nativeArrowKey(key, code) {
  for (const arrow of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
    if (key === arrow || code === arrow) return Object.freeze({ key: arrow, code: arrow });
  }
  return null;
}
