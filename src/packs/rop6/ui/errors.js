/** Shared named-refusal error factory for the pack-6 UI layer.
 *  Every throw site in `src/packs/rop6/ui/**` names its code via `PackError`.
 *  @module ui/rop6/errors
 */
import { PackError } from '../../../platform/primitives/errors.js';

export function rop6UiError(code, message) {
  return new PackError(`rop6-ui-${code}`, `rop6-ui-${code}: ${message}`, { pack: 'rop6', kind: 'ui' });
}

export function isRop6UiError(err) {
  return err instanceof PackError && err.pack === 'rop6' && err.kind === 'ui';
}
