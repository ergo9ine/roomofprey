// @ts-check
/**
 * Evidence-only panel visibility policy.
 *
 * panel-profile / panel-inventory / panel-transfer / panel-chars /
 * panel-keywords duplicate the original canvas notebook menus. They are
 * read-only evidence (mounted with readOnly data, never primary controls)
 * and stay hidden during ordinary public play once the native notebook
 * owns input. They remain mounted and readable only in the existing
 * `?inspect=1` diagnostic mode, or as a fallback while the native notebook
 * is unavailable.
 *
 * Browser-safe pure policy: no DOM at import. The app performs the single
 * `hidden` wiring; data mounting is untouched (never cleared).
 */

/**
 * Pure decision: should the evidence panels stay visible?
 *
 * @param {string} search - location.search style query (`?inspect=1`, `''`).
 * @param {boolean} [nativeCapable=true] - native notebook available.
 * @returns {boolean} true keeps panels mounted+visible, false hides them.
 */
export function shouldShowEvidencePanels(search, nativeCapable = true) {
  let params = null;
  try {
    params = new URLSearchParams(typeof search === 'string' ? search : '');
  } catch {
    params = null;
  }
  if (params && params.has('inspect')) return true;
  if (!nativeCapable) return true;
  return false;
}
