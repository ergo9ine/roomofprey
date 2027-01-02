// @ts-check

// ---------------------------------------------------------------------------
// Revision tokens (outer menu owner exclusivity)
// ---------------------------------------------------------------------------

/** Attach the owner revision to a state (immutable copy). Ownerless legacy default. */
export function withRevision(/** @type {any} */ state, /** @type {any} */ revision) {
  if (state === null || typeof state !== 'object') throw new TypeError('secondary-menu: state required');
  if (!Number.isInteger(revision)) throw new TypeError('secondary-menu: revision must be an integer');
  return Object.freeze({ ...state, ownerId: state.ownerId ?? null, ownerRevision: revision });
}

class MenuOwnerSequence {
  #seq = 0;

  /** @returns {string} */
  nextId() {
    this.#seq += 1;
    return `smo-${this.#seq}`;
  }
}

const MENU_OWNER_SEQUENCE = new MenuOwnerSequence();

/**
 * Allocate one opaque single-active owner token per menu opening. The
 * host keeps exactly one live owner; close/reopen/session replacement
 * must `detach()` the old token (or allocate a fresh one) so retained
 * callbacks and late paints from the previous opening go stale. Local
 * revision numbers alone may collide across reopened default owners,
 * so ownerless states must never be shared across openings.
 *
 * Same-owner revision contract (explicit, no automatic invalidation):
 * state transitions (`helpSetTopic`, selection moves, value changes)
 * preserve `ownerRevision` as-is. The OUTER host must call
 * `advanceOwner(owner)` on every selection/content transition and
 * `restampState(state, owner)` the resulting state, then pass the live
 * token to post-await paint checks. Components do not bump revisions
 * by themselves; an unstamped old plan under the same owner id AND the
 * same revision still passes `isLiveFor` — that staleness is the
 * host's to prevent by stamping. `withOwner`/`withRevision` alone are
 * construction helpers, not invalidation.
 */

export function createMenuOwner(/** @type {any} */ label = 'menu') {
  if (typeof label !== 'string') throw new TypeError('secondary-menu: owner label must be a string');
  const token = {
    id: MENU_OWNER_SEQUENCE.nextId(),
    label,
    revision: 0,
    alive: true,
    isLive() { return token.alive; },
    detach() { token.alive = false; },
    advance() {
      if (!token.alive) throw new Error('secondary-menu: detached owner cannot advance');
      token.revision += 1;
      return token.revision;
    },
  };
  return token;
}

/**
 * Advance the owner's revision by one (host calls this per
 * selection/content transition) and return the new revision.
 */

export function advanceOwner(/** @type {any} */ owner) {
  if (!owner || typeof owner.advance !== 'function') throw new TypeError('secondary-menu: owner token required');
  return owner.advance();
}

/**
 * Stamp an existing state with the owner's CURRENT revision (host calls
 * this on the post-transition state before painting/mounting). Returns
 * an immutable copy; the input is untouched.
 */

export function restampState(/** @type {any} */ state, /** @type {any} */ owner) {
  if (state === null || typeof state !== 'object') throw new TypeError('secondary-menu: state required');
  if (!owner || typeof owner.id !== 'string' || !Number.isInteger(owner.revision)) {
    throw new TypeError('secondary-menu: owner token required');
  }
  return Object.freeze({ ...state, ownerId: owner.id, ownerRevision: owner.revision });
}

/** Attach an explicit owner token snapshot to a state (immutable copy). */
export function withOwner(/** @type {any} */ state, /** @type {any} */ owner, /** @type {any} */ revision = 0) {
  if (state === null || typeof state !== 'object') throw new TypeError('secondary-menu: state required');
  if (!owner || typeof owner.id !== 'string') throw new TypeError('secondary-menu: owner token required');
  if (!Number.isInteger(revision)) throw new TypeError('secondary-menu: revision must be an integer');
  return Object.freeze({ ...state, ownerId: owner.id, ownerRevision: revision });
}

/**
 * True when the plan/state is live for `live`, which is either a
 * legacy revision number (only valid for ownerless plans) or an owner
 * token/`{ id, revision }` snapshot. Ownerless plans never match a
 * token and token plans never match a bare number.
 */

export function isLiveFor(/** @type {any} */ stateOrPlan, /** @type {any} */ live) {
  if (!stateOrPlan || typeof stateOrPlan !== 'object') return false;
  if (typeof live === 'number') {
    return (stateOrPlan.ownerId ?? null) === null && stateOrPlan.ownerRevision === live;
  }
  if (live && typeof live === 'object' && typeof live.id === 'string' && Number.isInteger(live.revision)) {
    if (typeof live.isLive === 'function' && !live.isLive()) return false;
    return stateOrPlan.ownerId === live.id && stateOrPlan.ownerRevision === live.revision;
  }
  return false;
}

/** True when the plan/state revision still matches the live owner. */
export function isCurrentRevision(/** @type {any} */ stateOrPlan, /** @type {any} */ liveRevision) {
  if (!stateOrPlan || typeof stateOrPlan !== 'object') return false;
  if (typeof liveRevision === 'object' && liveRevision !== null) return isLiveFor(stateOrPlan, liveRevision);
  return isLiveFor(stateOrPlan, liveRevision);
}
