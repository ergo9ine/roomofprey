// @ts-check
/**
 * Native secondary-menu render plans + painter (240x400 logical pixels).
 *
 * Pure plan builders over the states in `src/packs/rop1/presentation/ui/native-secondary-menu.js`.
 * Plans use ONLY original resources/native semantics: bitmap font text,
 * PNG-magenta / packed zero-key art (`p/RMGC`, `p/RMGM`, `p/RMKW`,
 * `p/RMPF`, `c/RPT1`), exact arrow/scrollbar line geometry, one-based
 * pages, and inclusive touch zones. There are no CSS/system-font ops,
 * no fallback art rectangles, and no swallowed missing-asset errors:
 * unavailable native portraits surface as an explicit
 * `{ op: 'missing-portrait' }` diagnostic, and the painter throws when
 * a required child is absent.
 *
 * Stale guard: every plan carries `ownerId` + `ownerRevision`;
 * `paintPlan` paints only for the live owner token (or, for ownerless
 * legacy plans, the matching numeric revision), so late rendering can
 * never repaint a replaced owner.
 *
 * Every structured op is drawable: `lr-select` expands to the fixed
 * left/right/slash text pens, `step-bars` to bar fills, and
 * `body-lines` carries the reflowed page items which the painter draws
 * through `text`/`drawIcon`. Non-drawing metadata (`touch-zone`,
 * `scrollbar`, `scrollbar-display-only`) never affects the painted
 * result. The painter throws when a required pen or art child is
 * absent — a missing body is never a successful paint.
 *
 * Browser-safe: no DOM/canvas at import; the adapter supplies pens.
 */

export { characterListPlan, characterDetailPlan, keywordMenuPlan, keywordDetailPlan, keywordDetailComposedPlan, endingCellPlan, endingDetailPlan } from './native-secondary-menu/keyword.js';
export { optionsPlan, quitMenuPlan, helpPlan } from './native-secondary-menu/options-help.js';
export { paintPlan, createRecordingAdapter } from './native-secondary-menu/paint.js';
