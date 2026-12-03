/**
 * Shared Pack-4 UI controller host-seam validator (`E10` §2.3 `DUP-14`).
 *
 * Consolidates 10 verbatim `isSeam` copies across `src/ui/rop4/*.js`.
 */

/**
 * Validate an optional host-seam callback; returns `null` when absent,
 * throws `TypeError` when present and not a function.
 */
export function isSeam(fn, name, controller = 'rop4') {
  if (fn === undefined || fn === null) return null;
  if (typeof fn !== 'function') {
    throw new TypeError(`rop4 ${controller} controller: ${name} must be a function (host seam) or absent`);
  }
  return fn;
}

/** Bind a controller name to produce a controller-scoped `isSeam(fn, name)` helper. */
export function createSeamChecker(controller) {
  const label = String(controller || 'rop4');
  return (fn, name) => isSeam(fn, name, label);
}
