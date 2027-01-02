// @ts-check
/** Isolated native terminal host: GO/credits + ranking/exit ownership.
 *
 * Task: `.analysis/opencode/task.md` (isolated host integration only).
 * This module owns ONLY small pure host lifecycle helpers over the
 * accepted component APIs. It never touches VM/game/state/profile/
 * store/player actions, art/font/text, audio algorithms, or route data.
 * Product side-effects (session.resolveGameOver/returnToMenu, BGM track
 * ownership, canvas paint, DOM mounts) stay in src/app.js; this module
 * only decides identity, interception, and receipt validity.
 *
 * - GO kinds 0..3 bind one presentation owner to (session object,
 *   pending id, occurrence generation). Credits binds to (session
 *   object, credits occurrence). Ranking/exit bind to (title request
 *   generation).
 * - Receipts are produced ONLY by actual successful paint; planned/
 *   stale/failed paints never produce one. Invalid/zero-paint/
 *   wrong-kind/stale canaries must fail validation.
 * - GO/credits input interception: while presentation owns canvas,
 *   generic confirm/next/investigate/use/save/menu/pause/minimap inputs
 *   are owned (blocked); Chrome-only fullscreen (and sound chrome) may
 *   pass through. No hidden manual resolver fallback exists.
 * - Cadence: host inherits gameTickMs; no private interval/fake clocks.
 */

export const TERMINAL_WAITS = Object.freeze(['gameover', 'credits']);

/** True when the snapshot wait owns the terminal canvas. */
export function isTerminalWait(/** @type {any} */ wait) {
  return wait === 'gameover' || wait === 'credits';
}

/**
 * Pending identity key for one terminal occurrence. Binds the live
 * session object reference (never serialized bytes), the typed pending
 * request, and a host occurrence counter bumped on every new wait entry.
 * Pure: callers hold the session reference; this only formats keys.
 */
export function terminalPendingKey(/** @type {any} */ { sessionRef, wait, pendingId, occurrence } = {}) {
  if (typeof sessionRef !== 'object' || sessionRef === null) {
    throw new TypeError('native-terminal-host: sessionRef object required');
  }
  if (wait !== 'gameover' && wait !== 'credits') {
    throw new RangeError(`native-terminal-host: wait gameover/credits required, got ${String(wait)}`);
  }
  if (!Number.isInteger(pendingId) && wait === 'gameover') {
    throw new TypeError('native-terminal-host: gameover pendingId integer required');
  }
  if (!Number.isInteger(occurrence) || occurrence < 0) {
    throw new RangeError('native-terminal-host: occurrence must be >= 0');
  }
  return Object.freeze({ sessionRef, wait, pendingId, occurrence });
}

/** True when a mapped game key action must be intercepted under GO/credits. */
export function shouldInterceptGameAction(/** @type {any} */ action) {
  // Chrome-only keys pass through; everything that could resolve, skip,
  // or mutate room state is owned while presentation holds the canvas.
  if (action === 'fullscreen' || action === 'sound') return false;
  return true;
}

const TERMINAL_FAMILIES = new Set(['gameover', 'credits', 'network']);

function assertReceiptFamilyKind(/** @type {any} */ f) {
  if (!TERMINAL_FAMILIES.has(f.family)) {
    throw new RangeError(`native-terminal-host: family gameover/credits/network required, got ${String(f.family)}`);
  }
  if (f.family !== 'gameover') return;
  if (!Number.isInteger(f.kind) || f.kind < 0 || f.kind > 3) {
    throw new RangeError(`native-terminal-host: GO kind 0..3 required, got ${String(f.kind)}`);
  }
  if (!Number.isInteger(f.nativeState) || f.nativeState < 0 || f.nativeState > 12) {
    throw new RangeError(`native-terminal-host: nativeState 0..12 required, got ${String(f.nativeState)}`);
  }
}

function assertReceiptRevisionFields(/** @type {any} */ f) {
  if (!Number.isInteger(f.revision) || f.revision < 0) {
    throw new TypeError('native-terminal-host: revision integer >= 0 required');
  }
  if (!Number.isInteger(f.generation) || f.generation < 0) {
    throw new TypeError('native-terminal-host: generation integer >= 0 required');
  }
  if (!Number.isInteger(f.sessionToken)) {
    throw new TypeError('native-terminal-host: integer sessionToken required');
  }
  if (!Number.isInteger(f.request)) {
    throw new TypeError('native-terminal-host: integer request generation required');
  }
}

function assertReceiptPaintFields(/** @type {any} */ f) {
  if (!Number.isInteger(f.occurrence) || f.occurrence < 0) {
    throw new TypeError('native-terminal-host: occurrence integer >= 0 required');
  }
  if (!Number.isInteger(f.paintSerial) || f.paintSerial < 1) {
    throw new TypeError('native-terminal-host: paintSerial integer >= 1 required');
  }
  if (!Number.isInteger(f.mapId) && f.mapId !== null) {
    throw new TypeError('native-terminal-host: mapId integer or null required');
  }
}

function assertReceiptPending(/** @type {any} */ f) {
  if (f.family === 'gameover' && f.wait !== 'gameover') {
    throw new RangeError('native-terminal-host: gameover receipt needs wait gameover');
  }
  if (f.family === 'credits' && f.wait !== 'credits') {
    throw new RangeError('native-terminal-host: credits receipt needs wait credits');
  }
  if (f.pending === null || typeof f.pending !== 'object' || Array.isArray(f.pending)) {
    throw new TypeError('native-terminal-host: pending snapshot required');
  }
  if (f.family === 'gameover') {
    if (f.pending.type !== 'gameover' || !Number.isInteger(f.pending.id) || f.pending.id !== f.kind) {
      throw new RangeError('native-terminal-host: gameover receipt needs exact pending {type:gameover,id:kind}');
    }
  }
  if (f.family === 'credits' && f.pending.type !== 'credits') {
    throw new RangeError('native-terminal-host: credits receipt needs pending type credits');
  }
}

/**
 * Create a terminal paint receipt. Produced ONLY after an actual
 * successful staged paint commit; callers must never call this for
 * planned/stale/failed paints. All fields required; wrong-kind,
 * zero-paint, foreign-identity, and stale identities fail validation
 * downstream. `occurrence` binds the host terminal occurrence,
 * `request` binds the app request generation, and `paintSerial` is the
 * owner's 1-based successful-paint serial (0/negative never valid).
 */
export function createTerminalReceipt(/** @type {any} */ {
  family, kind, nativeState, revision, generation,
  sessionToken, request, occurrence, paintSerial,
  mapId, wait, pending,
} = {}) {
  const f = {
    family, kind, nativeState, revision, generation,
    sessionToken, request, occurrence, paintSerial,
    mapId, wait, pending,
  };
  assertReceiptFamilyKind(f);
  assertReceiptRevisionFields(f);
  assertReceiptPaintFields(f);
  assertReceiptPending(f);
  return Object.freeze({
    family: f.family, kind: f.kind ?? null, nativeState: f.nativeState ?? null,
    revision: f.revision, generation: f.generation, sessionToken: f.sessionToken,
    request: f.request, occurrence: f.occurrence, paintSerial: f.paintSerial,
    mapId: f.mapId, wait: f.wait ?? null,
    pending: Object.freeze({ ...f.pending }),
    paintedAt: Date.now(),
  });
}

function receiptNumericOk(/** @type {any} */ r) {
  if (!r || typeof r !== 'object') return false;
  if (!Number.isInteger(r.revision) || r.revision < 0) return false;
  if (!Number.isInteger(r.generation) || r.generation < 0) return false;
  if (!Number.isInteger(r.sessionToken)) return false;
  if (!Number.isInteger(r.request)) return false;
  if (!Number.isInteger(r.occurrence) || r.occurrence < 0) return false;
  if (!Number.isInteger(r.paintSerial) || r.paintSerial < 1) return false;
  return true;
}

function receiptMetaOk(/** @type {any} */ r) {
  if (typeof r.paintedAt !== 'number' || !Number.isFinite(r.paintedAt) || r.paintedAt <= 0) return false;
  if (!r.pending || typeof r.pending !== 'object' || Array.isArray(r.pending)) return false;
  return TERMINAL_FAMILIES.has(r.family);
}

function liveNumericOk(/** @type {any} */ live) {
  if (!live || typeof live !== 'object') return false;
  if (!Number.isInteger(live.revision) || !Number.isInteger(live.generation)) return false;
  if (!Number.isInteger(live.sessionToken) || !Number.isInteger(live.request)) return false;
  return Number.isInteger(live.occurrence) && Number.isInteger(live.paintSerial);
}

function liveMetaOk(/** @type {any} */ pair) {
  const { receipt, live } = pair;
  if (!TERMINAL_FAMILIES.has(live.family)) return false;
  if (receipt.family !== live.family) return false;
  if (live.mapId === undefined || live.wait === undefined || live.pending === undefined) return false;
  if (!live.pending || typeof live.pending !== 'object' || Array.isArray(live.pending)) return false;
  return true;
}

function terminalIdentityEqual(/** @type {any} */ pair) {
  const { receipt, live } = pair;
  return [
    receipt.revision === live.revision,
    receipt.generation === live.generation,
    receipt.sessionToken === live.sessionToken,
    receipt.request === live.request,
    receipt.occurrence === live.occurrence,
    receipt.paintSerial === live.paintSerial,
    receipt.mapId === live.mapId,
    receipt.wait === live.wait,
    receipt.kind === live.kind,
  ].every(Boolean);
}

function gameoverKindOk(/** @type {any} */ pair) {
  const { receipt, live } = pair;
  if (!Number.isInteger(receipt.kind) || receipt.kind < 0 || receipt.kind > 3) return false;
  if (!Number.isInteger(live.kind) || live.kind < 0 || live.kind > 3) return false;
  if (!Number.isInteger(receipt.nativeState) || receipt.nativeState < 0 || receipt.nativeState > 12) return false;
  return receipt.wait === 'gameover' && live.wait === 'gameover';
}

function gameoverPendingOk(/** @type {any} */ pair) {
  const { receipt, live } = pair;
  if (receipt.pending.type !== 'gameover' || receipt.pending.id !== receipt.kind) return false;
  if (live.pending.type !== 'gameover' || live.pending.id !== receipt.kind) return false;
  return receipt.pending.type === live.pending.type && receipt.pending.id === live.pending.id;
}

function creditsReceiptOk(/** @type {any} */ pair) {
  const { receipt, live } = pair;
  if (receipt.kind !== null || live.kind !== null) return false;
  if (receipt.wait !== 'credits' || live.wait !== 'credits') return false;
  if (receipt.pending.type !== 'credits' || live.pending.type !== 'credits') return false;
  // Credits binds its actual origin identity (GO2 -> credits).
  if (receipt.pending.gameOverId !== 2 || live.pending.gameOverId !== 2) return false;
  return receipt.pending.gameOverId === live.pending.gameOverId;
}

function networkReceiptOk(/** @type {any} */ pair) {
  const { receipt, live } = pair;
  // Network has its own explicit identity contract; never a terminal proof.
  if (receipt.pending.type !== 'network' || live.pending.type !== 'network') return false;
  if (receipt.pending.netState !== live.pending.netState) return false;
  return receipt.pending.sel === live.pending.sel;
}

function terminalFamilyOk(/** @type {any} */ pair) {
  if (pair.receipt.family === 'gameover') return gameoverKindOk(pair) && gameoverPendingOk(pair);
  if (pair.receipt.family === 'credits') return creditsReceiptOk(pair);
  return networkReceiptOk(pair);
}

/**
 * Validate one observed receipt against the live terminal owner observed
 * on the same poll. `live` is the readonly current terminal identity:
 * `{ revision, generation, sessionToken, request, occurrence,
 *   paintSerial, kind?, wait?, mapId?, pending? }`.
 * Returns true only for the exact current-owner successful paint.
 * Old-owner receipts (different occurrence/request/sessionToken, or a
 * smaller paintSerial before the new owner's first paint), wrong typed
 * pending, empty pending, negative revision, foreign generation/session,
 * missing paintedAt, and zero/failed paints all fail. No legacy fallback:
 * every listed live field must be present and exact.
 */
export function isCurrentTerminalReceipt(/** @type {any} */ receipt, /** @type {any} */ live) {
  if (!receiptNumericOk(receipt) || !receiptMetaOk(receipt)) return false;
  if (!liveNumericOk(live) || !liveMetaOk({ receipt, live })) return false;
  const pair = { receipt, live };
  return terminalIdentityEqual(pair) && terminalFamilyOk(pair);
}

/** GO asset group names by kind (exact manifest record names). */
export function gameOverAssetGroups(/** @type {any} */ kind) {
  if (!Number.isInteger(kind) || kind < 0 || kind > 3) {
    throw new RangeError(`native-terminal-host: kind 0..3 required, got ${String(kind)}`);
  }
  if (kind === 2) return Object.freeze({ rec: 's/REC1', remMini: 's/REM1', remTitle: 's/REM2' });
  return Object.freeze({ rec: 's/REC0', rem: 's/REM0' });
}

/** Ranking return selection/BGM (original row3 / clip 8). */
export const NETWORK_RETURN_SELECTION = 3;
export const NETWORK_RETURN_BGM = 8;
/** Exit return selection (original row4). */
export const EXIT_RETURN_SELECTION = 4;

/** True when a network intent is the exact consumed return-main. */
export function isNetworkReturnMain(/** @type {any} */ intent, /** @type {any} */ { selection = NETWORK_RETURN_SELECTION, restoreBgm = NETWORK_RETURN_BGM } = {}) {
  if (!intent || intent.type !== 'return-main') return false;
  return intent.selection === selection && intent.restoreBgm === restoreBgm;
}
