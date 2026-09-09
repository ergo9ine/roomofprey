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
export function isTerminalWait(wait) {
  return wait === 'gameover' || wait === 'credits';
}

/**
 * Pending identity key for one terminal occurrence. Binds the live
 * session object reference (never serialized bytes), the typed pending
 * request, and a host occurrence counter bumped on every new wait entry.
 * Pure: callers hold the session reference; this only formats keys.
 */
export function terminalPendingKey({ sessionRef, wait, pendingId, occurrence } = {}) {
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
export function shouldInterceptGameAction(action) {
  // Chrome-only keys pass through; everything that could resolve, skip,
  // or mutate room state is owned while presentation holds the canvas.
  if (action === 'fullscreen' || action === 'sound') return false;
  return true;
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
export function createTerminalReceipt({
  family, kind, nativeState, revision, generation,
  sessionToken, request, occurrence, paintSerial,
  mapId, wait, pending,
} = {}) {
  if (family !== 'gameover' && family !== 'credits' && family !== 'network') {
    throw new RangeError(`native-terminal-host: family gameover/credits/network required, got ${String(family)}`);
  }
  if (family === 'gameover') {
    if (!Number.isInteger(kind) || kind < 0 || kind > 3) {
      throw new RangeError(`native-terminal-host: GO kind 0..3 required, got ${String(kind)}`);
    }
    if (!Number.isInteger(nativeState) || nativeState < 0 || nativeState > 12) {
      throw new RangeError(`native-terminal-host: nativeState 0..12 required, got ${String(nativeState)}`);
    }
  }
  if (!Number.isInteger(revision) || revision < 0) {
    throw new TypeError('native-terminal-host: revision integer >= 0 required');
  }
  if (!Number.isInteger(generation) || generation < 0) {
    throw new TypeError('native-terminal-host: generation integer >= 0 required');
  }
  if (!Number.isInteger(sessionToken)) {
    throw new TypeError('native-terminal-host: integer sessionToken required');
  }
  if (!Number.isInteger(request)) {
    throw new TypeError('native-terminal-host: integer request generation required');
  }
  if (!Number.isInteger(occurrence) || occurrence < 0) {
    throw new TypeError('native-terminal-host: occurrence integer >= 0 required');
  }
  if (!Number.isInteger(paintSerial) || paintSerial < 1) {
    throw new TypeError('native-terminal-host: paintSerial integer >= 1 required');
  }
  if (!Number.isInteger(mapId) && mapId !== null) {
    throw new TypeError('native-terminal-host: mapId integer or null required');
  }
  if (family === 'gameover' && wait !== 'gameover') {
    throw new RangeError('native-terminal-host: gameover receipt needs wait gameover');
  }
  if (family === 'credits' && wait !== 'credits') {
    throw new RangeError('native-terminal-host: credits receipt needs wait credits');
  }
  if (pending === null || typeof pending !== 'object' || Array.isArray(pending)) {
    throw new TypeError('native-terminal-host: pending snapshot required');
  }
  if (family === 'gameover') {
    if (pending.type !== 'gameover' || !Number.isInteger(pending.id) || pending.id !== kind) {
      throw new RangeError('native-terminal-host: gameover receipt needs exact pending {type:gameover,id:kind}');
    }
  }
  if (family === 'credits') {
    if (pending.type !== 'credits') {
      throw new RangeError('native-terminal-host: credits receipt needs pending type credits');
    }
  }
  return Object.freeze({
    family, kind: kind ?? null, nativeState: nativeState ?? null,
    revision, generation, sessionToken, request, occurrence, paintSerial,
    mapId, wait: wait ?? null,
    pending: Object.freeze({ ...pending }),
    paintedAt: Date.now(),
  });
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
export function isCurrentTerminalReceipt(receipt, live) {
  if (!receipt || typeof receipt !== 'object') return false;
  if (!live || typeof live !== 'object') return false;
  if (!Number.isInteger(receipt.revision) || receipt.revision < 0) return false;
  if (!Number.isInteger(receipt.generation) || receipt.generation < 0) return false;
  if (!Number.isInteger(receipt.sessionToken)) return false;
  if (!Number.isInteger(receipt.request)) return false;
  if (!Number.isInteger(receipt.occurrence) || receipt.occurrence < 0) return false;
  if (!Number.isInteger(receipt.paintSerial) || receipt.paintSerial < 1) return false;
  if (typeof receipt.paintedAt !== 'number' || !Number.isFinite(receipt.paintedAt) || receipt.paintedAt <= 0) return false;
  if (!receipt.pending || typeof receipt.pending !== 'object' || Array.isArray(receipt.pending)) return false;
  if (receipt.family !== 'gameover' && receipt.family !== 'credits' && receipt.family !== 'network') return false;
  // Live identity must be complete and exact (no legacy partial match,
  // no generic family bypass): family/map/wait/typed pending required.
  if (live.family !== 'gameover' && live.family !== 'credits' && live.family !== 'network') return false;
  if (receipt.family !== live.family) return false;
  if (!Number.isInteger(live.revision) || !Number.isInteger(live.generation)) return false;
  if (!Number.isInteger(live.sessionToken) || !Number.isInteger(live.request)) return false;
  if (!Number.isInteger(live.occurrence) || !Number.isInteger(live.paintSerial)) return false;
  if (live.mapId === undefined || live.wait === undefined || live.pending === undefined) return false;
  if (!live.pending || typeof live.pending !== 'object' || Array.isArray(live.pending)) return false;
  if (receipt.revision !== live.revision) return false;
  if (receipt.generation !== live.generation) return false;
  if (receipt.sessionToken !== live.sessionToken) return false;
  if (receipt.request !== live.request) return false;
  if (receipt.occurrence !== live.occurrence) return false;
  if (receipt.paintSerial !== live.paintSerial) return false;
  if (receipt.mapId !== live.mapId) return false;
  if (receipt.wait !== live.wait) return false;
  if (receipt.kind !== live.kind) return false;
  if (receipt.family === 'gameover') {
    if (!Number.isInteger(receipt.kind) || receipt.kind < 0 || receipt.kind > 3) return false;
    if (!Number.isInteger(live.kind) || live.kind < 0 || live.kind > 3) return false;
    if (!Number.isInteger(receipt.nativeState) || receipt.nativeState < 0 || receipt.nativeState > 12) return false;
    if (receipt.wait !== 'gameover' || live.wait !== 'gameover') return false;
    if (receipt.pending.type !== 'gameover' || receipt.pending.id !== receipt.kind) return false;
    if (live.pending.type !== 'gameover' || live.pending.id !== receipt.kind) return false;
    if (receipt.pending.type !== live.pending.type || receipt.pending.id !== live.pending.id) return false;
  } else if (receipt.family === 'credits') {
    if (receipt.kind !== null || live.kind !== null) return false;
    if (receipt.wait !== 'credits' || live.wait !== 'credits') return false;
    if (receipt.pending.type !== 'credits') return false;
    if (live.pending.type !== 'credits') return false;
    // Credits binds its actual origin identity (GO2 -> credits).
    if (receipt.pending.gameOverId !== 2) return false;
    if (live.pending.gameOverId !== 2) return false;
    if (receipt.pending.gameOverId !== live.pending.gameOverId) return false;
  } else {
    // Network has its own explicit identity contract; never a terminal proof.
    if (receipt.pending.type !== 'network') return false;
    if (live.pending.type !== 'network') return false;
    if (receipt.pending.netState !== live.pending.netState) return false;
    if (receipt.pending.sel !== live.pending.sel) return false;
  }
  return true;
}

/** GO asset group names by kind (exact manifest record names). */
export function gameOverAssetGroups(kind) {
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
export function isNetworkReturnMain(intent, { selection = NETWORK_RETURN_SELECTION, restoreBgm = NETWORK_RETURN_BGM } = {}) {
  if (!intent || intent.type !== 'return-main') return false;
  return intent.selection === selection && intent.restoreBgm === restoreBgm;
}
