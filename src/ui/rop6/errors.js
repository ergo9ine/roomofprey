/** Shared named-refusal error for the pack-6 UI layer.
 *  Every throw site in `src/ui/rop6/**` names its code; a refusal never
 *  crashes its caller silently — callers `catch` and read `.name`.
 *  @module ui/rop6/errors
 */
export class RoP6UiError extends Error {
  constructor(code, message) {
    super(`rop6-ui-${code}: ${message}`);
    this.name = `rop6-ui-${code}`;
  }
}
