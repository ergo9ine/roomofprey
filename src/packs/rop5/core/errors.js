/** RoP5 (Gray City) fail-closed error factory shared by core/UI hosts. @module core/rop5/errors */

import { PackError } from '../../../platform/primitives/errors.js';

/** Named, located UI-model failure backed by `PackError`. */
export function rop5UiError(kind, message) {
  return new PackError('ROP5_UI', `rop5-ui/${kind}: ${message}`, { pack: 'rop5', kind });
}
