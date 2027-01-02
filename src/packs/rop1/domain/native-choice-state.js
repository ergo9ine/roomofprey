// @ts-check
/**
 * Small native blocking-choice host helper (phase 9 input, 8..0 paints).
 *
 * The VM owns quest writes + resume (beginSelectConfirm/finishSelectResume);
 * the isolated component (src/ui/native-choice.js + src/render/native-choice.js)
 * owns geometry/input/phase art. This helper owns ONLY the host-side
 * identity math so app.js and tests share one seam:
 * - unconfirmed live select detection (phase 9 equivalent),
 * - controller request derivation from a VM snapshot (original labels/body/quests),
 * - exactly-once paint receipt keys (one onPaintSuccess per phase/selection),
 * - the original phase-9 right-softkey zone routing to the restricted
 *   reference entry (GMenuFrame_OnMsgGameMenu(1)).
 * No DOM, no session mutation, no paint here. src/game/player-actions.js
 * is a protected original runtime dependency and is never imported here.
 */
export const CHOICE_W = 240;
export const CHOICE_H = 400;

/**
 * Unconfirmed live blocking choice (native phase 9 owner): wait=select
 * with a pending select that has not committed its quest yet. Self-contained
 * over the snapshot shape; never touches player-actions guards.
 */
export function isUnconfirmedChoiceSnapshot(/** @type {any} */ snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return false;
  if (snapshot.error !== null && snapshot.error !== undefined) return false;
  if (snapshot.wait !== 'select') return false;
  if (snapshot.select === null || snapshot.select === undefined) return false;
  return snapshot.select.confirmed !== true;
}

export function choiceIdOf(/** @type {any} */ snapshot) {
  return snapshot?.select?.id ?? null;
}

/**
 * Controller request for a live select snapshot. Uses ONLY original
 * authored texts: labelText per option, dialogue rawText body, quest ids,
 * and the VM opcode (50 three-way / 51 two-way). Throws when no select waits.
 */
export function choiceRequestFor(/** @type {any} */ snapshot, /** @type {any} */ { W = CHOICE_W, H = CHOICE_H } = {}) {
  if (!snapshot || snapshot.wait !== 'select' || !snapshot.select) {
    throw new Error('native-choice-host: no selection waits');
  }
  const options = snapshot.select.options ?? [];
  if (options.length !== 2 && options.length !== 3) {
    throw new RangeError('native-choice-host: select needs 2 or 3 options');
  }
  const labels = options.map((/** @type {any} */ o) => {
    if (typeof o.labelText !== 'string') throw new TypeError('native-choice-host: original labelText required');
    return o.labelText;
  });
  const quests = options.map((/** @type {any} */ o) => o.questId);
  const body = snapshot.dialogue?.rawText ?? '';
  if (typeof body !== 'string') throw new TypeError('native-choice-host: body must be a string');
  const opcode = snapshot.select.opcode ?? (labels.length === 3 ? 50 : 51);
  const id = snapshot.select.id;
  if (typeof id !== 'string' || id.length === 0) throw new TypeError('native-choice-host: select id required');
  return { id, opcode, labels, body, quests, W, H };
}

/**
 * Exactly-once paint receipt tracker. A matching actual sync painted
 * result (id + drawn phase + selection) advances the controller once;
 * repeats for the same key return false (no second onPaintSuccess).
 * Any new select id resets the seen set via reset().
 */
export function createChoicePaintTracker() {
  /** @type {any} */ let ownerId = null;
  /** @type {any} */ const seen = new Set();
  return {
    reset(id = null) {
      ownerId = id;
      seen.clear();
    },
    ownerId: () => ownerId,
    /** True when this receipt is new and the caller should advance once. */
    shouldAdvance(/** @type {any} */ { id, drawn, selection }) {
      if (typeof id !== 'string' || id.length === 0) return false;
      if (ownerId !== id) {
        ownerId = id;
        seen.clear();
      }
      const key = `${id}:${String(drawn)}:${String(selection)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    },
  };
}

/**
 * Original shortcut leaf entry (GMenuFrame_OpenShortMenu 0x3b26c):
 * ASCII7 (0x37) runs Initialize(1) then CharMenu_OnMsgOpen(1); ASCII9
 * (0x39) runs Initialize(2) then KeywordMenu_OnMsgOpen(1). Both enter the
 * actual secondary leaf directly. Proven caller: ONLY the unconfirmed
 * live EventMgr selection (phase 9) uses this leaf entry. Ordinary room
 * 7/9 instead reach the notebook overview tab 1/2 through the queued
 * GameFrame_KeyProcess -> GMenuFrame_OnMsgGameMenu chain (no leaf yet),
 * like ordinary CLR (tab-0 overview), choice CLR (tab-1 overview), and
 * the choice right softkey (tab-1 overview). Narrow reusable mapping
 * chars->char / keywords->keyword resolving the leaf kind for the
 * pending-choice caller; ordinary callers open the overview instead and
 * enter the leaf only through real confirmation. Returns the secondary
 * kind ('char'/'keyword') or null.
 */
export function shortMenuLeafFor(/** @type {any} */ action) {
  if (action === 'chars') return 'char';
  if (action === 'keywords') return 'keyword';
  return null;
}

/**
 * Pack-1 right-softkey zone for SKIP phases on the 240x400 logical
 * framebuffer. GameFrame_drawGameSkip 0x3c9b4 paints the visible SKIP
 * button as a 57x15 rounded alpha-150 black backing at x183..239, y385..399
 * (corner table 0x6e46c = [5,3,2,1,1]) holding the 39x10 '# SKIP' label at
 * x199..237, y388..397 (MI_DrawImage(W-2, H-2) anchor 0x24). The APK's
 * MainFrame_checkPointSoftKey2 0x4db78 / MainFrame_isPointInZone 0x4db3c
 * only accept x198..238, y383..398.
 */
// Approved ROP1-B145 (S19-01): the APK's MainFrame_isPointInZone 0x4db3c includes x=238 and y=398 on the 40x15 zone; Pack 1 used strict upper bounds for every soft-key/HUD zone. For this SKIP zone the drawn-button rule below now decides the bounds, so B145's strict upper bounds no longer apply here (they still do for every other B145 zone).
// Approved ROP1-B259 (S06-01): the APK's 40x15 softkey zone is smaller than the 57x15 button it draws; Pack 1 grows the SKIP zone to the drawn button plus the APK's two extra rows above it, x183..239, y383..399, so every visible pixel of the rounded button starts the skip.
// S06-01 (round 25): the grown B259 zone applies only while the framed SKIP button is actually painted. Outside that framed-talk state the pre-B259 Pack-1 zone (Approved ROP1-B145, strict upper bounds) is x198..237, y383..397; the strip outside it stays ordinary OK. Packs 2-6 ignore buttonDrawn and keep x198..238, y383..398.
export const SKIP_SOFTKEY_ZONE = Object.freeze({ x0: 183, x1: 239, y0: 383, y1: 399 });
export const SKIP_SOFTKEY_ZONE_NO_BUTTON = Object.freeze({ x0: 198, x1: 237, y0: 383, y1: 397 });

export function isSkipSoftkeyPoint(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ { packId = 1, buttonDrawn = true } = {}) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (packId !== 1) {
    return x >= 198 && x <= 238 && y >= 383 && y <= 398;
  }
  const zone = buttonDrawn === false ? SKIP_SOFTKEY_ZONE_NO_BUTTON : SKIP_SOFTKEY_ZONE;
  return x >= zone.x0 && x <= zone.x1
    && y >= zone.y0 && y <= zone.y1;
}

/**
 * Pack-1 phase-9 right-softkey zone on the 240x400 logical framebuffer.
 * GameFrame_drawGameRBack 0x3cac4 paints the same 57x15 rounded alpha-150
 * backing at x183..239, y385..399 (corner table 0x6e480 = [5,3,2,1,1]) with
 * the 48x9 MENU CLR label anchored right-bottom at (W-2,H-2) = x190..237.
 * Native EventMgr_checkTouchPoint 0x357f8 calls MainFrame_checkPointSoftKey2
 * 0x4db78 (x198..238, y383..398) while the game is in a select phase 9, and a
 * hit routes to GMenuFrame_OnMsgGameMenu(1) — the restricted character/keyword
 * reference entry — before row hit testing. Never the ordinary GameFrame
 * 190..239/380..399 hitbox.
 */
// Approved ROP1-B139 (S10-01): the APK's MainFrame_checkPointSoftKey2 0x4db78 tests x198..238 while GameFrame_drawGameRBack 0x3cac4 draws MENU CLR at x190..237. For this choice-MENU zone the drawn-button rule below now decides the bounds (x183..239), so B139's x190 widening no longer applies here; B139's other zones (and Packs 2-6) keep their behaviour.
// Approved ROP1-B145 (S19-01): the APK's MainFrame_isPointInZone 0x4db3c includes x=238 and y=398; Pack 1 used strict upper bounds. For this choice-MENU zone the drawn-button rule below now decides the bounds, so B145's strict upper bounds no longer apply here (they still do for every other B145 zone).
// Approved ROP1-B259 (S06-01): grow the choice MENU zone to the drawn 57x15 button plus the APK's two extra rows above it, x183..239, y383..399, so every visible pixel of the rounded button opens the reference menu.
// S06-01 (round 25): the grown B259 MENU zone applies only while the framed MENU button is actually painted. When a choice shows without its MENU button the pre-B259 Pack-1 zone (Approved ROP1-B139) is x190..238, y383..398: x0 = 190 (the drawn MENU CLR left edge) with the APK's right edge and rows kept. Packs 2-6 ignore buttonDrawn and keep x198..238, y383..398.
export const CHOICE_SOFTKEY_ZONE = Object.freeze({ x0: 183, x1: 239, y0: 383, y1: 399 });
export const CHOICE_SOFTKEY_ZONE_NO_BUTTON = Object.freeze({ x0: 190, x1: 238, y0: 383, y1: 398 });

export function isChoiceSoftkeyPoint(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ { skip = false, packId = 1, buttonDrawn = true } = {}) {
  if (skip || packId !== 1) return isSkipSoftkeyPoint(x, y, { packId, buttonDrawn });
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const zone = buttonDrawn === false ? CHOICE_SOFTKEY_ZONE_NO_BUTTON : CHOICE_SOFTKEY_ZONE;
  return x >= zone.x0 && x <= zone.x1
    && y >= zone.y0 && y <= zone.y1;
}

/**
 * Pre-commit target-context drawable probe for the choice cursor art.
 * Runs the native CanvasImageSource brand check (createPattern) without
 * painting anything — the same gate paintNativeChoice documents. Every
 * rejection is the clear unavailable-art error with zero visible writes,
 * because the caller has not committed anything yet. Pure over ctx+art.
 */
export function probeDrawableOnContext(/** @type {any} */ ctx, /** @type {any} */ art) {
  if (!ctx || typeof ctx.createPattern !== 'function') {
    throw new Error('native choice art unavailable: p/RMGM[1] cannot be validated (target context has no drawable probe)');
  }
  let pattern = null;
  try {
    pattern = ctx.createPattern(art, 'no-repeat');
  } catch (err) {
    const name = (/** @type {any} */ (err))?.name ?? 'Error';
    throw new Error(`native choice art unavailable: p/RMGM[1] not drawable on target context (${name})`, { cause: err });
  }
  if (pattern === null || pattern === undefined) {
    throw new Error('native choice art unavailable: p/RMGM[1] not drawable on target context (rejected source)');
  }
  return true;
}

/**
 * Pure receipt agreement between a live VM snapshot, a controller
 * snapshot, and the captured owner id/phase/selection. The host additionally
 * gates on the actual session object, request generation, and paint
 * ownership around this primitive.
 */
export function isSameChoiceReceipt(/** @type {any} */ liveSnap, /** @type {any} */ ctrlSnap, /** @type {any} */ ownerId, /** @type {any} */ phase, /** @type {any} */ selection) {
  if (typeof ownerId !== 'string' || ownerId.length === 0) return false;
  if (!liveSnap || liveSnap.wait !== 'select' || !liveSnap.select) return false;
  if (liveSnap.select.id !== ownerId) return false;
  if (!ctrlSnap || ctrlSnap.id !== ownerId) return false;
  if (ctrlSnap.phase !== phase || ctrlSnap.selection !== selection) return false;
  if (ctrlSnap.detached === true || ctrlSnap.closed === true) return false;
  return true;
}

/**
 * Session-object identity for queued confirm callbacks and mounts.
 * Select ids restart per session generation, so an identical id string in
 * a replacement session must never rescue stale work: only the exact
 * captured session object validates.
 */
export function isSameOwnerSession(/** @type {any} */ ownerSession, /** @type {any} */ session) {
  return !!ownerSession && !!session && ownerSession === session;
}
