// @ts-check
/**
 * Pack-1 blocking-choice input: owner liveness, row select/confirm, queued points, softkeys, keys, art preflight, and receipts.
 */

import {
  CHOICE_SOFTKEY_ZONE,
  CHOICE_SOFTKEY_ZONE_NO_BUTTON,
  SKIP_SOFTKEY_ZONE,
  SKIP_SOFTKEY_ZONE_NO_BUTTON,
  isSameChoiceReceipt,
  isSameOwnerSession,
  probeDrawableOnContext,
} from '../../domain/native-choice-state.js';
import { pointInRowInclusive } from '../../presentation/ui/native-choice.js';
import {
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PolicyOf,
} from '../state.js';
import {
  NATIVE_CHOICE_SOFTKEY_ZONE,
  NATIVE_SKIP_SOFTKEY_ZONE,
  laneSession,
  laneRequest,
  laneMenuOpen,
  laneMinimapOpen,
  lanePaintBusy,
  laneBuildInspector,
  laneClearPanelSig,
  laneSyncChrome,
  laneRenderGame,
  laneRunAction,
  laneChildItems,
  laneGateCurrent,
  lanePaintIsOwner,
  pointInZone,
  STRICT_CHOICE_SOFTKEY_ZONE,
} from './shared-host.js';

/**
 * True when the owner matches the live session + pending select id.
 * @param {any} h
 * @returns {boolean}
 */
export function choiceOwnerLive(h) {
  const state = h.c.state.choice;
  const session = laneSession(h);
  if (!state.choiceOwner || !session || h.c.state.session.halt) return false;
  if (state.choiceOwner.session !== session) return false;
  try {
    const live = session.snapshot();
    if (!live || live.wait !== 'select' || !live.select) return false;
    return live.select.id === state.choiceOwner.id;
  } catch {
    /* expected: a halting VM snapshot cannot keep the owner live */
    return false;
  }
}

/**
 * Live select snapshot bound to one choice owner, or null.
 * @param {any} h
 * @param {any} owner
 */
function liveChoiceForOwner(h, owner) {
  const session = laneSession(h);
  let live = null;
  try {
    live = session.snapshot();
  } catch {
    /* expected: a halting VM snapshot rejects row input */
    return null;
  }
  if (!live || live.wait !== 'select' || !live.select || live.select.id !== owner.id) return null;
  if (live.select.confirmed === true) return null;
  return live;
}

/**
 * Phase-9 controller snapshot that can accept row movement, or null.
 * @param {any} owner
 * @param {number} index
 */
function choiceRowBefore(owner, index) {
  const before = owner.controller.snapshot();
  if (before.phase !== 9 || before.detached === true || before.closed === true) return null;
  if (!Number.isInteger(index) || index < 0 || index >= before.labels.length) return null;
  return before;
}

/**
 * Choice row select (tap different row / up-down): presentation only, no
 * VM write, no quest, no pump. Validates owner + phase 9 before touching
 * the controller.
 * @param {any} h
 * @param {number} index
 * @param {string} [expectedId]
 */
export function choiceSelectRow(h, index, expectedId) {
  if (laneMenuOpen(h)) return;
  if (!choiceOwnerLive(h)) return;
  const state = h.c.state.choice;
  const owner = state.choiceOwner;
  const session = laneSession(h);
  if (expectedId !== undefined && expectedId !== null && expectedId !== owner.id) return;
  if (!liveChoiceForOwner(h, owner)) return;
  const before = choiceRowBefore(owner, index);
  if (!before) return;
  const current = before.selection;
  if (index === current) {
    choiceConfirmRow(h, index, owner.id);
    return;
  }
  const delta = (index - current + before.labels.length) % before.labels.length;
  const steps = delta <= before.labels.length / 2 ? delta : delta - before.labels.length;
  const key = steps >= 0 ? 'ArrowDown' : 'ArrowUp';
  const count = Math.abs(steps);
  for (let i = 0; i < count; i++) {
    const after = owner.controller.snapshot();
    if (after.phase !== 9) return;
    owner.controller.handleKey(key);
  }
  if (session?.select) session.select.selected = owner.controller.snapshot().selection; // [lane-final] native checkTouchSelect @0x35670 strbne cursor move
  h.c.state.session.lastSnap = session.snapshot(); // [lane-final]
  laneBuildInspector(h); // [lane-final]
  laneClearPanelSig(h);
  laneSyncChrome(h);
  if (session.gamePack?.id !== 1 && !lanePaintBusy(h)) laneRenderGame(h, laneRequest(h));
}

/**
 * Choice confirm (OK/5 or selected-row tap): commits the quest immediately
 * via beginSelectConfirm, retains the select wait/body/queue (no pump).
 * The eight paints then run before finishSelectResume on the following
 * scheduled Pack1 event tick (other packs at the phase-0 close paint).
 * @param {any} h
 * @param {number} index
 * @param {string} [expectedId]
 */
export function choiceConfirmRow(h, index, expectedId) {
  if (laneMenuOpen(h)) return;
  if (!choiceOwnerLive(h)) return;
  const state = h.c.state.choice;
  const owner = state.choiceOwner;
  const session = laneSession(h);
  if (expectedId !== undefined && expectedId !== null && expectedId !== owner.id) return;
  const token = laneRequest(h);
  // Capture the exact session/owner objects (not just the id string):
  // select ids restart per session generation, so an identical id in a
  // replacement session must never rescue this stale confirm.
  const scheduledSession = session;
  const scheduledOwner = owner;
  if (lanePaintBusy(h)) {
    h.c.state.input.pendingActions.push({
      label: 'choice',
      thunk: () => {
        if (laneSession(h) !== scheduledSession) return;
        if (h.c.state.choice.choiceOwner !== scheduledOwner) return;
        choiceConfirmRow(h, index, expectedId);
      },
    });
    return;
  }
  laneRunAction(h, 'choice', () => {
    if (laneSession(h) !== scheduledSession) return;
    if (h.c.state.choice.choiceOwner !== scheduledOwner) return;
    if (!choiceOwnerLive(h)) return;
    if (h.c.state.choice.choiceOwner.id !== owner.id || laneSession(h) !== session) return;
    const live = session.snapshot();
    if (!live || live.wait !== 'select' || !live.select || live.select.id !== owner.id) return;
    if (live.select.confirmed === true) return;
    const ctrl = h.c.state.choice.choiceOwner.controller.snapshot();
    if (ctrl.phase !== 9 || ctrl.detached === true || ctrl.closed === true) return;
    const target = Number.isInteger(index) ? index : ctrl.selection;
    if (target !== ctrl.selection) return;
    const intent = h.c.state.choice.choiceOwner.controller.handleKey('Enter');
    if (!intent || intent.effect !== 'confirm') return;
    if (intent.id !== owner.id) return;
    session.beginSelectConfirm(intent.index, owner.id);
    // Native OK commits the quest, then tail-calls keyPressedInTextBox
    // (0x37988/0x37990 -> 0x35450). A selected-row tap sends the SAME
    // -5 callback (0x35758..0x35768); up/down does not arm this latch.
    // Keep the input intent on this exact owner/textbox. It is consumed
    // by a subsequent tickTextBox, never by the input callback.
    if (session.gamePack?.id === 1 && session.dialogue) {
      owner.textboxProceed = { textbox: session.dialogue };
    }
    h.c.state.session.lastSnap = session.snapshot();
    laneClearPanelSig(h);
    laneSyncChrome(h);
    // EventMgr_KeyPressed only arms phase8; drawSelect consumes it on the
    // next native Render. An input repaint advances the close one tick early.
    if (session.gamePack?.id !== 1 && !lanePaintBusy(h)) laneRenderGame(h, token);
  });
}

/** Choice key branch (wins over legacy focus + keyContextAllows filter). */
// MainFrame_PointPressed stores the first positive-X point; EventMgr_Render
// consumes it before tickEvent. KeyPressed remains immediate in between.
/**
 * @param {any} h
 * @param {number} x
 * @param {number} y
 * @returns {void}
 */
export function queueNativeChoicePoint(h, x, y) {
  const state = h.c.state.choice;
  const session = laneSession(h);
  if (session?.gamePack?.id !== 1 || !choiceOwnerLive(h) || laneMenuOpen(h)
    || h.c.state.minigame.mg || laneMinimapOpen(h) || h.c.state.session.paused) return;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const pending = state.choiceOwner.pendingPoint;
  const patchEnabled = rop1PatchEnabled(h.c, 'ROP1-B20');
  // Approved ROP1-B20 (S06-07): the APK keeps a pending point only while X>0; the port also keeps X=0.
  const blocked = patchEnabled ? pending?.x >= 0 : pending?.x > 0;
  if (blocked) {
    if (patchEnabled && pending?.x === 0) {
      rop1FirePatch(h.c, 'ROP1-B20', 'choice.queueNativeChoicePoint.zeroX', { x, y });
    }
    return;
  }
  state.choiceOwner.pendingPoint = { x, y };
}

/**
 * @param {any} h
 * @param {number} index
 * @param {string} expectedId
 */
export function queueNativeChoiceRow(h, index, expectedId) {
  const state = h.c.state.choice;
  if (!choiceOwnerLive(h) || state.choiceOwner.id !== expectedId) return;
  const ctrl = state.choiceOwner.controller.snapshot();
  if (ctrl.phase !== 9 || ctrl.closed === true || ctrl.detached === true) return;
  const row = ctrl.rows.find(/** @type {(value: any) => boolean} */ ((value) => value.index === index));
  if (row) queueNativeChoicePoint(h, row.x + row.w / 2, row.y + row.h / 2);
}

/**
 * True when the live framed body paints its soft-key button (SKIP/MENU).
 * @param {any} h
 * @param {any} liveSnap
 * @returns {boolean}
 */
function choiceButtonDrawn(h, liveSnap) {
  const liveDialogue = liveSnap?.dialogue ?? null;
  const framedBody = liveDialogue !== null && liveDialogue.mode !== 2 && liveDialogue.mode !== 3
    && !(liveDialogue.mode === null && !liveDialogue.face);
  const session = laneSession(h);
  const pagesCache = h.c.state.screen.pagesCache;
  const retiredChoiceTextbox = pagesCache != null
    && pagesCache.textbox === session?.dialogue && pagesCache.nativeTextboxRetired === true;
  return framedBody && !retiredChoiceTextbox;
}

/**
 * Policy-aware right-softkey hit test for the choice owner.
 *
 * // Approved ROP1-B259 (S06-01): phase 0 is a SKIP phase, so the grown drawn-button zone x183..239, y383..399 (SKIP_SOFTKEY_ZONE) applies; the phase-9 choice zone below is x183..239, y383..399 too.
 * // S06-01 (round 25): the grown zone applies only while the framed SKIP button is painted ? the phase0 paint draws 'skip' only when planHudForSnapshot planned 'menu' over a framed (non-centred, non-caption) body that was not retired. Otherwise the pre-B259 Pack-1 zone (Approved ROP1-B145: x198..237, y383..397) applies.
 * // Approved ROP1-B259 (S06-01): the APK tests x198..238 while the MENU CLR button is drawn as a 57x15 box at x183..239, y385..399; Pack 1 grows the phase-9 choice soft-key zone to that drawn button plus the APK's two extra rows above it, x183..239, y383..399 (CHOICE_SOFTKEY_ZONE).
 * // S06-01 (round 25): the grown MENU zone applies only while the framed MENU button is painted (planHudForSnapshot textRight === 'menu' over a non-retired framed body). A choice shown without its MENU button keeps the pre-B259 Pack-1 zone (Approved ROP1-B139: x190..238, y383..398).
 * @param {any} h
 * @param {number} x
 * @param {number} y
 * @param {{ skip?: boolean, buttonDrawn?: boolean }} [options]
 * @returns {boolean}
 */
function choiceSoftkeyHit(h, x, y, options = {}) {
  const skip = options.skip === true;
  const buttonDrawn = options.buttonDrawn !== false;
  const nativeZone = skip ? NATIVE_SKIP_SOFTKEY_ZONE : NATIVE_CHOICE_SOFTKEY_ZONE;
  const nativeHit = pointInZone(x, y, nativeZone);
  if (rop1PatchEnabled(h.c, 'ROP1-B259') && buttonDrawn) {
    const zone = skip ? SKIP_SOFTKEY_ZONE : CHOICE_SOFTKEY_ZONE;
    const hit = pointInZone(x, y, zone);
    if (hit && !nativeHit) {
      rop1FirePatch(h.c, 'ROP1-B259', skip ? 'choice.skipSoftkey.grown' : 'choice.menuSoftkey.grown', { x, y, buttonDrawn });
    }
    return hit;
  }
  const strict = rop1PatchEnabled(h.c, 'ROP1-B145');
  if (skip) {
    const hit = strict ? pointInZone(x, y, SKIP_SOFTKEY_ZONE_NO_BUTTON) : nativeHit;
    if (strict && !hit && nativeHit) {
      rop1FirePatch(h.c, 'ROP1-B145', 'choice.skipSoftkey.strictBounds', { x, y });
    }
    return hit;
  }
  if (rop1PatchEnabled(h.c, 'ROP1-B139')) {
    const hit = pointInZone(x, y, CHOICE_SOFTKEY_ZONE_NO_BUTTON);
    if (hit && !nativeHit) {
      rop1FirePatch(h.c, 'ROP1-B139', 'choice.menuSoftkey.leftEdge', { x, y });
    }
    return hit;
  }
  const hit = strict ? pointInZone(x, y, STRICT_CHOICE_SOFTKEY_ZONE) : nativeHit;
  if (strict && !hit && nativeHit) {
    rop1FirePatch(h.c, 'ROP1-B145', 'choice.menuSoftkey.strictBounds', { x, y });
  }
  return hit;
}

/**
 * Guards shared by both choice-point phases.
 * @param {any} h
 * @param {any} owner
 * @returns {boolean}
 */
function choicePointConsumable(h, owner) {
  const state = h.c.state;
  const session = state.session.session;
  if (session?.gamePack?.id !== 1 || !choiceOwnerLive(h) || state.choice.choiceOwner !== owner) return false;
  if (laneMenuOpen(h) || state.minigame.mg || laneMinimapOpen(h) || state.session.paused) return false;
  return true;
}

/**
 * @param {any} h
 * @param {any} owner
 * @param {any} ctrl
 * @param {{ x: number, y: number }} point
 */
function consumeChoiceSkipPoint(h, owner, ctrl, point) {
  const session = laneSession(h);
  const liveSnap = session.snapshot();
  const buttonDrawn = choiceButtonDrawn(h, liveSnap);
  if (ctrl.id !== owner.id || !choiceSoftkeyHit(h, point.x, point.y, { skip: true, buttonDrawn })) return;
  if (liveSnap.skipping === true) return;
  h.c.api?.unlockAudio?.();
  session.setSkipEvent?.(true);
  h.c.state.session.lastSnap = session.snapshot();
  laneBuildInspector(h);
}

/**
 * @param {any} h
 * @param {any} owner
 * @param {any} ctrl
 * @param {{ x: number, y: number }} point
 */
function consumeChoiceMenuPoint(h, owner, ctrl, point) {
  const session = laneSession(h);
  // EventMgr_checkTouchPoint 0x357f8 tests the softkey on the one
  // Render-owned point, before row hit testing (0x35828).
  const liveSnap = session.snapshot();
  const buttonDrawn = choiceButtonDrawn(h, liveSnap);
  if (choiceSoftkeyHit(h, point.x, point.y, { buttonDrawn })) {
    h.c.api?.unlockAudio?.();
    // EventMgr_checkTouchPoint 0x35788 (0x35810..0x35820) is called from
    // EventMgr_Render 0x39688: GMenuFrame_OnMsgGameMenu(1) 0x3b2b8 runs
    // GMenuFrame_Initialize 0x3b208 (Char/KW/Option init, setSelMenu) and
    // GMenuFrame_SetElementFunc 0x3af28, which installs GMenuFrame_Render
    // 0x3b484 for the NEXT 50 ms tick (MyTimer_setFrameRateMenu 0x56760).
    // The entered EventMgr_Render still runs EventMgr_tickEvent 0x39510,
    // EventMgr_drawMap 0x3786c, EventMgr_drawText and EventMgr_drawSelect
    // 0x35b30 and paints its retiring choice frame. Keep the menu state
    // install, but let gameStep commit it only after this tick's own
    // EventMgr paint; the first GMenuFrame composition is the next tick.
    owner.pendingMenuOpen = { tab: 1, refMode: true, request: laneRequest(h), ownerId: owner.id };
    return;
  }
  const row = choiceTapRow(ctrl, point.x, point.y, rop1PolicyOf(h.c));
  if (row === null) return;
  if (row === ctrl.selection) {
    choiceConfirmRow(h, row, owner.id);
    return;
  }
  if (owner.controller.handleTap(point.x, point.y).effect !== 'select') return;
  session.select.selected = owner.controller.snapshot().selection;
  h.c.state.session.lastSnap = session.snapshot();
  laneBuildInspector(h);
  laneClearPanelSig(h);
  laneSyncChrome(h);
}

/**
 * Consume the one Render-owned native choice point.
 * @param {any} h
 * @returns {void}
 */
export function consumeNativeChoicePoint(h) {
  const owner = h.c.state.choice.choiceOwner;
  const point = owner?.pendingPoint;
  if (!point || point.x < 0 || lanePaintBusy(h)) return;
  owner.pendingPoint = null;
  if (!choicePointConsumable(h, owner)) return;
  const ctrl = owner.controller.snapshot();
  if (ctrl.closed === true || ctrl.detached === true) return;
  // Phase0 is no longer a select popup: checkTouchPoint 0x357bc calls
  // checkPointSoftKey, whose '#' dispatch sets skip at 0x379c0 BEFORE
  // tickEvent. Render then holds the eighth frame (0x396b4..0x396c8).
  if (ctrl.phase === 0) {
    consumeChoiceSkipPoint(h, owner, ctrl, point);
    return;
  }
  if (ctrl.phase !== 9) return;
  consumeChoiceMenuPoint(h, owner, ctrl, point);
}

/**
 * @param {any} h
 * @param {string} action
 * @returns {boolean}
 */
export function handleChoiceKey(h, action) {
  const session = laneSession(h);
  if (!choiceOwnerLive(h)) return false;
  if (laneMenuOpen(h) || h.c.state.minigame.mg || laneMinimapOpen(h) || h.c.state.session.paused) return false;
  const state = h.c.state.choice;
  const owner = state.choiceOwner;
  let live = null;
  try {
    live = session.snapshot();
  } catch {
    /* expected: a halting VM snapshot rejects choice keys */
    return false;
  }
  if (!live || live.wait !== 'select' || !live.select || live.select.id !== owner.id) return false;
  if (live.select.confirmed === true) return true;
  const ctrl = owner.controller.snapshot();
  if (ctrl.phase !== 9 || ctrl.detached === true || ctrl.closed === true) return true;
  if (action === 'up' || action === 'down') {
    owner.controller.handleKey(action === 'up' ? 'ArrowUp' : 'ArrowDown');
    if (session?.select) session.select.selected = owner.controller.snapshot().selection; // [lane-final] native KeyPressed @0x378fc key_UpDown @0x515f0 cursor move
    h.c.state.session.lastSnap = session.snapshot(); // [lane-final]
    laneBuildInspector(h); // [lane-final]
    laneClearPanelSig(h);
    laneSyncChrome(h);
    // Native choice movement updates state without painting in KeyPressed.
    if (session.gamePack?.id !== 1 && !lanePaintBusy(h)) laneRenderGame(h, laneRequest(h));
    return true;
  }
  if (action === 'confirm') {
    choiceConfirmRow(h, ctrl.selection, owner.id);
    return true;
  }
  return false;
}

/**
 * Choice row hit row (EventMgr_checkTouchSelect @ 0x35670 row loop): the
 * first row whose inclusive rect contains the integer logical point, or
 * null on a gap/margin miss. Pure over the controller snapshot; the canvas
 * tap branch uses it to route a same-row tap to the single confirm path
 * while the controller is still phase 9. Exported as the host regression
 * seam (same predicate and row order as the controller's own loop).
 *
 * Approved ROP1-B145 (S19-01): the APK's MainFrame_isPointInLine 0x4db1c
 * includes y=400 and each zone's x0+len edge; Pack 1 uses strict upper
 * bounds (y380..399, x < x0 + len).
 *
 * @param {any} ctrlSnap
 * @param {number} x
 * @param {number} y
 * @param {any} [policy]
 * @returns {number | null}
 */
export function choiceTapRow(ctrlSnap, x, y, policy = null) {
  const rows = ctrlSnap?.rows;
  if (!Array.isArray(rows)) return null;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const row of rows) {
    if (pointInRowInclusive(x, y, row, policy)) return row.index;
  }
  return null;
}

/**
 * Resolve actual decoded p/RMGM[1] + bitmap font for choice preflight.
 * @param {any} h
 * @returns {Promise<any>}
 */
export async function resolveChoiceArt(h) {
  const font = h.c.renderer?.font ?? h.c.state.assets.bitmapFont;
  if (!font || typeof font.drawLine !== 'function') {
    throw new Error('native choice art unavailable: native-bitmap-font');
  }
  let items = null;
  try {
    items = laneChildItems(h, 'p/RMGM');
  } catch {
    throw new Error('native choice art unavailable: p/RMGM[1]');
  }
  const item = Array.isArray(items) ? items[1] ?? null : null;
  if (!item) throw new Error('native choice art unavailable: p/RMGM[1]');
  const decoded = await h.c.renderer?.loadImage?.(item.url, item.format);
  if (decoded === null || decoded === undefined) {
    throw new Error('native choice art unavailable: p/RMGM[1]');
  }
  const rmgm = [];
  rmgm[1] = decoded;
  return { rmgm, font };
}

/**
 * Pre-commit target-context drawable probe for the choice cursor art
 * (pure helper over ctx+art; zero visible writes by construction).
 * @param {any} targetRenderer
 * @param {any} assets
 */
export function probeChoiceDrawable(targetRenderer, assets) {
  return probeDrawableOnContext(targetRenderer?.ctx, assets?.rmgm?.[1]);
}

/**
 * Exact receipt validation for a prepared choice frame: actual session
 * object, current request generation, paint ownership, live VM select id,
 * and controller id/phase/selection must all match the captured values.
 * Called before asynchronous preparation, after it, and immediately
 * before commit and tick.
 * @param {any} h
 * @param {any} owner
 * @param {number} phase
 * @param {number} selection
 * @param {number} token
 * @returns {boolean}
 */
export function choiceReceiptCurrent(h, owner, phase, selection, token) {
  const session = laneSession(h);
  if (!isSameOwnerSession(owner?.session, session)) return false;
  if (!laneGateCurrent(h, token)) return false;
  if (!lanePaintIsOwner(h, token)) return false;
  let live = null;
  try {
    live = session.snapshot();
  } catch {
    /* expected: a halting VM snapshot fails the receipt */
    return false;
  }
  let cur = null;
  try {
    cur = owner.controller.snapshot();
  } catch {
    /* expected: a detached controller fails the receipt */
    return false;
  }
  return isSameChoiceReceipt(live, cur, owner.id, phase, selection);
}
