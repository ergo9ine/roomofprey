/** RoP5 (Gray City) UI form host: fail-closed error. @module ui/rop5/errors */

/** Named, located UI-model failure. `kind` is stable for tests. */
export class RoP5UiError extends Error {
  constructor(kind, message) {
    super(`rop5-ui/${kind}: ${message}`);
    this.name = 'RoP5UiError';
    this.kind = kind;
  }
}
