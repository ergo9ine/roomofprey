// @ts-check
/**
 * Pack-1 (`검은방`) world-input lane — display-point projection and event-zone tap decisions.
 *
 * Extracted from `../world-input.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { isRoomIdle } from '../../application/player-actions.js';
import {
  CHOICE_SOFTKEY_ZONE,
  CHOICE_SOFTKEY_ZONE_NO_BUTTON,
  SKIP_SOFTKEY_ZONE,
  SKIP_SOFTKEY_ZONE_NO_BUTTON,
} from '../../domain/native-choice-state.js';
import { screenToWorld } from '../../../../platform/classic/viewport.js';
import { LEFT_SOFTKEY_ZONE, isLeftSoftkeyPoint } from '../state.js';
import {
  lanePatchEnabled,
  laneFirePatch,
  minigameOf,
  lanePackId,
  pointInZone,
  NATIVE_CHOICE_SOFTKEY_ZONE,
  STRICT_CHOICE_SOFTKEY_ZONE,
  NATIVE_SKIP_SOFTKEY_ZONE,
} from './shared.js';

/**
 * Guest-point short circuit: packs 1/2 share the DOWN-time pair, pack 3 has
 * its own. Returns null when the event carries no guest point.
 * @param {any} event
 * @param {number} packId
 * @returns {any}
 */
export function guestLogicalPoint(event, packId) {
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
export function docOf(c) {
  return c?.doc ?? c?.document ?? c?.runtime?.document
    ?? (typeof document !== 'undefined' ? document : null);
}

/** @param {any} c */
export function laneCanvas(c) {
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
export function pointerSurface(source, event, packId, canvas) {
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
export function projectDisplayPoint(event, packId, surface, canvas) {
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
export function projectPack12DisplayPoint(event, packId, surface, canvas) {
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
export function projectPack3DisplayPoint(event, surface, canvas) {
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
export function projectRectPoint(event, surface, packId) {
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
export function leftSoftkeyHit(x, y, source) {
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
export function rightSoftkeyHit(x, y, packId, options = {}, source = null) {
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
export function eventSkipButtonDrawn(snap, yieldSkipDrawn) {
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
export function eventRightZoneVerdict(logical, snap, pack, buttonDrawn, source) {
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
