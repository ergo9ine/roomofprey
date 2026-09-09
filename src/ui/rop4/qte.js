// SUPERSEDED (not used by the app any more): see src/ui/rop4/qtehost.js / src/game/rop4/qte4.js (QTE::Touch_Proc @0xc5154 tests the press against the
// GameFrame view rectangle; keys arrive as the SDKCanvas::translateCode masks: arrows 1 / 2 / 4 / 8, digits 0x80 << d).
/**
 * RoP4 QTE input (key/tap acceptance -> the model's existing input).
 *
 * Maps what QTE::keyPressed @0xc5068 / Touch_Proc @0xc5154 accept, and when,
 * onto the headless model's input (the driver in src/render/rop4/qte.js:
 * tap()/mashFull()/expire() + the one-shot commit()). The ui layer NEVER
 * verdicts: every accepted press routes into the SAME driver latch the
 * headless phone cases use; commit() stays the single verdict path. The flag
 * latch doubles as the synchro one-shot ([+0x73] @0xc50b8): a press with flag
 * already latched is rejected as already-latched (the driver itself stays
 * idempotent — tap() re-latches harmlessly — so the host passes a FRESH
 * describe() per event for the one-shot to bite).
 *
 * Native rules (qte-build.md §1.5):
 * - key == 0x40000 ignored @0xc5068-74; jump table @0xc5088 = PC+8 (@0xc5080,
 *   cmp #7 @0xc507c, DEFAULT @0xc5084 -> exit @0xc50b4); kinds mod 4 -> tap
 *   @0xc50a8 / mash @0xc50f8 / hold @0xc5120 / synchro @0xc50b8.
 * - isPressRightKey @0xc49ec: touch ([+0x72] != 0 — permanent @0xc562c):
 *   0x10 -> accept; else keypad: [+0x5a] > 9: UP 8 -> 10, DOWN 2 -> 11,
 *   LEFT 4 -> 12, RIGHT 1 -> 13 (@0xc4a14-4c); [+0x5a] <= 9:
 *   UM_getKeyValue @0xd28cc - 7 == [+0x5a] (@0xc4a54-74; decoder: key <= 1
 *   -> 0, else bit position — numeral keys are bitmasks 2^7..2^16).
 * - Window: tap kinds need phase 1 (@0xc50a8-50b0 — a wrong key IN the
 *   window verdicts LOSE @0xc5138-40); mash/hold/synchro arms have no phase
 *   gate of their own; synchro is one-shot ([+0x73] @0xc50b8-50c8 — the
 *   port's flag latch is the equivalent: already-latched rejects re-press).
 * - Touch_Proc @0xc5154: press -> box 1 -> keyPressed(0x10) @0xc51cc;
 *   release -> box 2 -> keyReleased(0x10) @0xc521c (hold kinds clear [+0x70]
 *   @0xc49bc-48). The boxes are sprite boxes tested by the inclusive AABB
 *   @0x97e24 — the port's region is the drawn-bounds union (qteTapRegion).
 *
 * Model gaps (all NAMED; each names the VM-DIFF field that removes it):
 * - Keypad keys need the banked targetKey ([+0x5a] @0xc56cc, VM DIFF):
 *   without it they fail closed (rejected-with-reason, never guessed).
 *   Taps (0x10) need nothing — touch mode accepts them unconditionally.
 * - Mash multi-press, hold press/release, and the synchro tap-frame window
 *   ([+0x6b] in [15,24] @0xc53e4) collapse into the model's single flag
 *   latch (tap() -> flag -> commit): the collapse lives in the MODEL (where
 *   headless already behaves this way), never in this mapping. pressCount /
 *   tapFrame (VM DIFF) restore the per-press/window verdicts.
 * - Timeout: qteTimedOut exposes the native rule (@0xc5334-50/@0xc5494,
 *   same constant as the plan's timeout art); the HOST expires+commits (see
 *   the app.js DIFF) — this module only predicates, never commits.
 */
import {
  ROP4_QTE_KEY,
  ROP4_QTE_SYNCHRO_WINDOW,
  qteKindGroup,
  qteTimeoutTick,
  qteTapRegion,
  qteRegionContains,
  resolveRoP4QteLayers,
} from '../../render/rop4/qte.js';

function failQteInput(what, msg) {
  throw new Error(`rop4 QTE input: ${what}: ${msg}`);
}

/**
 * UM_getKeyValue @0xd28cc: key <= 1 -> 0 (@0xd28cc-@0xd28d4), else the bit
 * position (key 2 -> 1, 4 -> 2, 8 -> 3, ...). Native numerals are bitmasks
 * 2^7..2^16; isPressRightKey subtracts 7 (@0xc4a54-74).
 */
export function qteKeyValue(key) {
  if (!Number.isInteger(key)) failQteInput('key', `integer key code required, got ${String(key)}`);
  if (key <= 1) return 0;
  let v = key;
  let n = 0;
  while (v > 1) {
    v >>= 1;
    n += 1;
  }
  return n;
}

/** Numeral target for a keypad key (decoder - 7 @0xc4a54-74; -7.. for non-numerals, never matching 0..9). */
export function qteNumeralTarget(key) {
  return qteKeyValue(key) - 7;
}

/**
 * qteAcceptsKey({targetKey}, key) — isPressRightKey @0xc49ec, exactly:
 * 0x40000 -> false (@0xc5068); 0x10 -> true (touch mode permanent @0xc562c);
 * targetKey > 9: UP/DOWN/LEFT/RIGHT -> 10/11/12/13 (@0xc4a14-4c); targetKey
 * <= 9: numeral decoder - 7 == target (@0xc4a54-74). targetKey null/undefined
 * (VM DIFF not banked) -> keypad keys fail closed (false); taps still true.
 */
export function qteAcceptsKey({ targetKey = null } = {}, key) {
  if (!Number.isInteger(key)) failQteInput('key', `integer key code required, got ${String(key)}`);
  if (key === ROP4_QTE_KEY.ignored) return false;
  if (key === ROP4_QTE_KEY.tap) return true;
  if (targetKey === null || targetKey === undefined) return false;
  if (!Number.isInteger(targetKey) || targetKey < 0 || targetKey > 13) {
    failQteInput('targetKey', `0..13 required (Random::getInt(0,13) @0xc56bc), got ${String(targetKey)}`);
  }
  if (targetKey > 9) {
    if (key === ROP4_QTE_KEY.up) return targetKey === 10;
    if (key === ROP4_QTE_KEY.down) return targetKey === 11;
    if (key === ROP4_QTE_KEY.left) return targetKey === 12;
    if (key === ROP4_QTE_KEY.right) return targetKey === 13;
    return false;
  }
  return qteNumeralTarget(key) === targetKey;
}

/**
 * qteTimedOut({kind, aux, frame}) — the native timeout rule (same constant
 * the plan paints timeout-lose art by, qteTimeoutTick): tap/mash/hold
 * 15+37L (@0xc5334-50), synchro 34 (@0xc546c-98). The HOST calls
 * driver.expire() + driver.commit(false) when true and uncommitted.
 */
export function qteTimedOut({ kind, aux, frame } = {}) {
  if (!Number.isInteger(frame)) failQteInput('frame', `integer required, got ${String(frame)}`);
  return frame >= qteTimeoutTick(kind, aux);
}

/**
 * acceptRoP4QteTap({qteState, plan, assets, resolved, x, y, driver}) ->
 * frozen {accepted, reason, ...}. Touch_Proc press path @0xc5154-@0xc51d4:
 * tap inside the drawn-bounds region (qteTapRegion over resolveRoP4QteLayers
 * — pass `resolved` to reuse the paint's resolution, or `assets` to resolve
 * here) injects 0x10 while the window is open (plan phase 0/1, driver
 * uncommitted, flag unlatched) and routes to driver.tap() — the SAME latch
 * headless uses. Tap kinds additionally need phase 1 (@0xc50a8). Rejections
 * name their reason (no-qte / already-committed / already-latched /
 * window-closed / window-not-open / outside-region / no-region); taps never
 * verdict directly.
 */
export function acceptRoP4QteTap({ qteState, plan, assets = null, resolved = null, x, y, driver } = {}) {
  if (!Number.isInteger(x) || !Number.isInteger(y)) {
    failQteInput('tap', `integer x/y required, got ${String(x)},${String(y)}`);
  }
  if (!qteState || qteState.active !== true) {
    return Object.freeze({ accepted: false, reason: 'no-qte' });
  }
  if (!driver || typeof driver.tap !== 'function' || typeof driver.isCommitted !== 'function') {
    failQteInput('driver', 'mounted QTE driver (tap/isCommitted) required — verdicts route through it, never around it');
  }
  if (driver.isCommitted()) return Object.freeze({ accepted: false, reason: 'already-committed' });
  if (qteState.flag === true) return Object.freeze({ accepted: false, reason: 'already-latched' });
  if (!plan || plan.empty === true || (plan.phase !== 0 && plan.phase !== 1)) {
    return Object.freeze({ accepted: false, reason: 'window-closed' });
  }
  if (qteKindGroup(plan.kind) === 0 && plan.phase !== 1) {
    return Object.freeze({ accepted: false, reason: 'window-not-open' });
  }
  const layers = resolved ?? (assets ? resolveRoP4QteLayers(plan, assets) : null);
  if (!layers) failQteInput('resolved', 'resolved layers (or plan + assets to resolve here) required for the tap region');
  const region = qteTapRegion(layers);
  if (!region) return Object.freeze({ accepted: false, reason: 'no-region' });
  if (!qteRegionContains(region, x, y)) {
    return Object.freeze({ accepted: false, reason: 'outside-region', region });
  }
  const out = driver.tap();
  if (!out || out.ok !== true) {
    return Object.freeze({ accepted: false, reason: 'already-latched', region });
  }
  return Object.freeze({ accepted: true, reason: 'tap-in-window', region, flag: out.flag });
}

/**
 * acceptRoP4QteKey({qteState, plan, key, targetKey, driver}) -> frozen
 * {accepted, reason, ...}. The keypad path (arrows/numerals checked by
 * qteAcceptsKey against the banked targetKey; without it they fail closed).
 * Window rules mirror the tap path (tap kinds need phase 1 @0xc50a8);
 * accepted keys route to driver.tap() (tap/hold/synchro mechanics) — the
 * mash per-press sweep needs pressCount (VM DIFF; headless uses mashFull()
 * for the saturate, unchanged).
 */
export function acceptRoP4QteKey({ qteState, plan, key, targetKey = null, driver } = {}) {
  if (!Number.isInteger(key)) failQteInput('key', `integer key code required, got ${String(key)}`);
  if (!qteState || qteState.active !== true) {
    return Object.freeze({ accepted: false, reason: 'no-qte' });
  }
  if (!driver || typeof driver.tap !== 'function' || typeof driver.isCommitted !== 'function') {
    failQteInput('driver', 'mounted QTE driver (tap/isCommitted) required — verdicts route through it, never around it');
  }
  if (driver.isCommitted()) return Object.freeze({ accepted: false, reason: 'already-committed' });
  if (qteState.flag === true) return Object.freeze({ accepted: false, reason: 'already-latched' });
  if (!plan || plan.empty === true || (plan.phase !== 0 && plan.phase !== 1)) {
    return Object.freeze({ accepted: false, reason: 'window-closed' });
  }
  if (qteKindGroup(plan.kind) === 0 && plan.phase !== 1) {
    return Object.freeze({ accepted: false, reason: 'window-not-open' });
  }
  if (!qteAcceptsKey({ targetKey }, key)) {
    return Object.freeze({
      accepted: false,
      reason: targetKey === null || targetKey === undefined ? 'no-target-key' : 'wrong-key',
    });
  }
  const out = driver.tap();
  if (!out || out.ok !== true) {
    return Object.freeze({ accepted: false, reason: 'already-latched' });
  }
  return Object.freeze({ accepted: true, reason: 'key-accepted', flag: out.flag });
}

export { ROP4_QTE_KEY, ROP4_QTE_SYNCHRO_WINDOW };
